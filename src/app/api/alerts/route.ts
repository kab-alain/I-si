import { NextResponse } from 'next/server';
import { authorize } from '@/lib/auth/session';
import {
  canDeleteAlerts,
  canReviewAlerts,
} from '@/lib/auth/permissions';
import {
  acknowledgeAlert,
  deleteAlert,
  getAlertById,
  getAllAlerts,
  markAlertPublished,
  reviewAlert,
  saveAlert,
} from '@/lib/db/alerts-db';
import {
  getSentDedupeKeysForAlert,
  recordNotificationDelivery,
} from '@/lib/db/notifications-db';
import { getActiveSubscriptions, updateLastNotified } from '@/lib/db/google-sheets-db';
import { getSystemConfig } from '@/lib/db/settings-db';
import { evaluateRiskAlerts } from '@/lib/alerts/alert-engine';
import {
  canTransitionAlertReview,
  deliverApprovedAlertNotifications,
  isAlertFreshForPublication,
} from '@/lib/alerts/notification-workflow';
import { sendWeatherAlertEmail } from '@/lib/email/mailer';
import { generateWeatherAlertEmail } from '@/lib/email/templates';
import { saveAuditLog } from '@/lib/audit';
import type { AlertEvaluationInput } from '@/lib/types/alerts';

export async function GET(request: Request) {
  try {
    const access = await authorize(request);
    if (access.error) return access.error;

    const { searchParams } = new URL(request.url);
    const scope = searchParams.get('scope');
    const isReviewer = canReviewAlerts(access.user.role);

    // Public users may only view analyst-approved / published advisories
    const publicOnly = !isReviewer || scope === 'public';
    const alerts = await getAllAlerts({ publicOnly });

    return NextResponse.json({
      alerts,
      roleScope: publicOnly ? 'approved_public' : 'review_queue',
    });
  } catch (error: unknown) {
    console.error('[API Alerts GET]', error);
    return NextResponse.json({ error: 'Failed to fetch alerts' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const access = await authorize(request);
    if (access.error) return access.error;
    const body = await request.json();
    const { action } = body;

    // 1. Authorized Analyst / Admin review decision: approve or reject
    if (action === 'approve' || action === 'reject') {
      if (!canReviewAlerts(access.user.role)) {
        return NextResponse.json(
          { error: 'Authorized Analyst or Admin access is required to review notifications.' },
          { status: 403 }
        );
      }
      const { alertId, reviewNotes } = body;
      if (typeof alertId !== 'string' || !alertId.trim()) {
        return NextResponse.json({ error: 'alertId is required' }, { status: 400 });
      }
      if (reviewNotes != null && (typeof reviewNotes !== 'string' || reviewNotes.length > 500)) {
        return NextResponse.json({ error: 'Invalid review notes' }, { status: 400 });
      }

      const existing = await getAlertById(alertId);
      if (!existing) {
        return NextResponse.json({ error: 'Alert not found' }, { status: 404 });
      }

      const targetStatus = action === 'approve' ? 'approved' : 'rejected';
      const transition = canTransitionAlertReview(existing.reviewStatus, targetStatus, access.user.role);
      if (!transition.allowed) {
        return NextResponse.json({ error: transition.reason }, { status: 409 });
      }

      const updated = await reviewAlert(
        alertId,
        targetStatus,
        { id: access.user.id, email: access.user.email },
        reviewNotes
      );
      if (!updated) {
        return NextResponse.json({ error: 'Alert could not be updated' }, { status: 409 });
      }

      await saveAuditLog(`alert_${targetStatus}`, {
        user: access.user.email,
        role: access.user.role,
        alertId,
        analysisId: updated.analysisId ?? null,
        reviewNotes: reviewNotes ?? null,
        details: `Analyst ${access.user.email} marked [${updated.analysisType}] ${updated.type} alert (${updated.score}/100) as ${targetStatus}.`,
        time: new Date().toISOString(),
      });

      return NextResponse.json({ alert: updated });
    }

    // 2. Authorized Analyst / Admin publication & controlled delivery of an APPROVED alert
    if (action === 'publish') {
      if (!canReviewAlerts(access.user.role)) {
        return NextResponse.json(
          { error: 'Authorized Analyst or Admin access is required to publish notifications.' },
          { status: 403 }
        );
      }
      const { alertId } = body;
      if (typeof alertId !== 'string' || !alertId.trim()) {
        return NextResponse.json({ error: 'alertId is required' }, { status: 400 });
      }

      const existing = await getAlertById(alertId);
      if (!existing) {
        return NextResponse.json({ error: 'Alert not found' }, { status: 404 });
      }

      const transition = canTransitionAlertReview(existing.reviewStatus, 'published', access.user.role);
      if (!transition.allowed) {
        return NextResponse.json({ error: transition.reason }, { status: 409 });
      }

      const config = await getSystemConfig();
      const freshness = isAlertFreshForPublication(existing, new Date(), config.maxDataLagDays);
      if (!freshness.fresh) {
        return NextResponse.json(
          { error: `Stale or expired alert cannot be published: ${freshness.reason}` },
          { status: 422 }
        );
      }

      const subscriptions = await getActiveSubscriptions();
      const sentDedupeKeys = await getSentDedupeKeysForAlert(existing.id);
      const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

      const delivery = await deliverApprovedAlertNotifications(existing, subscriptions, {
        approvedByUserId: access.user.id,
        notificationRadiusKm: config.notificationRadiusKm,
        existingDedupeKeys: sentDedupeKeys,
        sendEmail: async (subscription, emailAlert) => {
          const unsubscribeUrl = `${baseUrl}/api/notifications/unsubscribe?token=${subscription.unsubscribeToken}`;
          const emailContent = generateWeatherAlertEmail([emailAlert], subscription, unsubscribeUrl);
          return sendWeatherAlertEmail({
            to: subscription.email,
            subject: emailContent.subject,
            html: emailContent.html,
            text: emailContent.text,
            subscription,
            alerts: [emailAlert],
          });
        },
        recordDelivery: recordNotificationDelivery,
        markLastNotified: updateLastNotified,
      });

      const published = await markAlertPublished(existing.id);

      await saveAuditLog('alert_published', {
        user: access.user.email,
        role: access.user.role,
        alertId: existing.id,
        sent: delivery.sent,
        failed: delivery.failed,
        skippedDuplicate: delivery.skippedDuplicate,
        skippedIneligible: delivery.skippedIneligible,
        details: `Published approved ${existing.type} alert (${existing.score}/100): sent=${delivery.sent}, failed=${delivery.failed}, skipped_dup=${delivery.skippedDuplicate}.`,
        time: new Date().toISOString(),
      });

      return NextResponse.json({
        alert: published ?? { ...existing, reviewStatus: 'published' },
        delivery: {
          sent: delivery.sent,
          failed: delivery.failed,
          skippedDuplicate: delivery.skippedDuplicate,
          skippedIneligible: delivery.skippedIneligible,
        },
      });
    }

    // 3. Acknowledge alert (Analyst or Admin)
    if (action === 'acknowledge') {
      if (!canReviewAlerts(access.user.role)) {
        return NextResponse.json(
          { error: 'Authorized Analyst or Admin access required' },
          { status: 403 }
        );
      }
      const { alertId } = body;
      if (typeof alertId !== 'string' || !alertId.trim()) {
        return NextResponse.json({ error: 'alertId required' }, { status: 400 });
      }
      const updated = await acknowledgeAlert(alertId, access.user.email);
      if (!updated) {
        return NextResponse.json({ error: 'Alert not found' }, { status: 404 });
      }
      return NextResponse.json({ alert: updated });
    }

    // 4. Delete alert (Admin ONLY)
    if (action === 'delete') {
      if (!canDeleteAlerts(access.user.role)) {
        return NextResponse.json({ error: 'Administrator access required' }, { status: 403 });
      }
      const { alertId } = body;
      if (typeof alertId !== 'string' || !alertId.trim()) {
        return NextResponse.json({ error: 'alertId required' }, { status: 400 });
      }
      const deleted = await deleteAlert(alertId);
      if (!deleted) {
        return NextResponse.json({ error: 'Alert not found' }, { status: 404 });
      }
      await saveAuditLog('alert_deleted', {
        user: access.user.email,
        alertId,
        details: `Administrator deleted alert ${alertId}`,
        time: new Date().toISOString(),
      });
      return NextResponse.json({ success: true });
    }

    // 5. Evaluate valid assessment / prediction scores against Admin thresholds
    const input = body as AlertEvaluationInput;
    if (
      input.lat === undefined ||
      input.lon === undefined ||
      (input.floodScore === undefined && input.droughtScore === undefined)
    ) {
      return NextResponse.json(
        { error: 'lat, lon, and at least one of floodScore or droughtScore are required' },
        { status: 400 }
      );
    }

    const validFlood =
      input.floodScore === null ||
      input.floodScore === undefined ||
      (typeof input.floodScore === 'number' && Number.isFinite(input.floodScore) && input.floodScore >= 0 && input.floodScore <= 1);
    const validDrought =
      input.droughtScore === null ||
      input.droughtScore === undefined ||
      (typeof input.droughtScore === 'number' && Number.isFinite(input.droughtScore) && input.droughtScore >= 0 && input.droughtScore <= 1);

    if (
      !Number.isFinite(input.lat) ||
      !Number.isFinite(input.lon) ||
      Math.abs(input.lat) > 90 ||
      Math.abs(input.lon) > 180 ||
      !validFlood ||
      !validDrought ||
      (input.analysisType != null &&
        input.analysisType !== 'assessment' &&
        input.analysisType !== 'prediction') ||
      (input.method != null && (typeof input.method !== 'string' || input.method.length > 64)) ||
      (input.horizonDays != null &&
        (!Number.isInteger(input.horizonDays) || input.horizonDays < 1 || input.horizonDays > 90)) ||
      (input.locationLabel != null &&
        (typeof input.locationLabel !== 'string' || input.locationLabel.length > 120))
    ) {
      return NextResponse.json({ error: 'Invalid environmental indicator' }, { status: 400 });
    }

    const config = await getSystemConfig();
    const candidates = evaluateRiskAlerts(
      {
        ...input,
        floodScore: input.floodScore ?? null,
        droughtScore: input.droughtScore ?? null,
        userEmail: access.user.email,
      },
      config.thresholds
    );

    // Public users see indicative local previews only — never persist unreviewed public queue items
    if (!canReviewAlerts(access.user.role)) {
      return NextResponse.json({ alerts: candidates, created: 0, requiresAnalystReview: true });
    }

    const savedAlerts = [];
    let createdCount = 0;

    for (const candidate of candidates) {
      const { alert: persisted, created } = await saveAlert(candidate, access.user.id);
      savedAlerts.push(persisted);
      if (created) {
        createdCount++;
        await saveAuditLog('alert_created', {
          user: access.user.email,
          role: access.user.role,
          alertId: persisted.id,
          analysisId: persisted.analysisId ?? null,
          analysisType: persisted.analysisType,
          method: persisted.method ?? null,
          horizonDays: persisted.horizonDays ?? null,
          reviewStatus: persisted.reviewStatus,
          details: `[${persisted.analysisType}] ${persisted.type} candidate alert (${persisted.score}/100) queued for analyst review at ${persisted.location.label ?? persisted.district ?? `${persisted.location.lat}, ${persisted.location.lon}`}`,
          time: new Date().toISOString(),
        });
      }
    }

    return NextResponse.json({
      alerts: savedAlerts,
      created: createdCount,
      deduplicated: candidates.length - createdCount,
      requiresAnalystReview: true,
    });
  } catch (error: unknown) {
    console.error('[API Alerts POST]', error);
    return NextResponse.json({ error: 'Failed to process alert' }, { status: 500 });
  }
}
