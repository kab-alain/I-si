import { NextResponse } from 'next/server';
import { authorize } from '@/lib/auth/session';
import { query } from '@/lib/db/postgres';
import { saveAuditLog } from '@/lib/audit';
import { getRecentAnalyses } from '@/lib/db/analyses-db';
import { getNotificationDeliveryTotals, getSentDedupeKeysForAlert, recordNotificationDelivery } from '@/lib/db/notifications-db';
import { getAllAlerts, markAlertPublished } from '@/lib/db/alerts-db';
import { getActiveSubscriptions, updateLastNotified } from '@/lib/db/google-sheets-db';
import { getSystemConfig } from '@/lib/db/settings-db';
import { deliverApprovedAlertNotifications, isAlertFreshForPublication } from '@/lib/alerts/notification-workflow';
import { sendAdminTestEmail, sendWeatherAlertEmail } from '@/lib/email/mailer';
import { generateWeatherAlertEmail } from '@/lib/email/templates';

export async function GET(request: Request) {
  try {
    const access = await authorize(request, ['admin']);
    if (access.error) return access.error;

    const dbStart = Date.now();
    const [
      sessionsRes,
      rateLimitRes,
      tableCountsRes,
      analysisSummaryRes,
      recentAnalyses,
      deliveriesRes,
      deliveryTotals,
    ] = await Promise.all([
      query(
        `SELECT s.token_hash AS "sessionId",
                s.user_id AS "userId",
                u.email,
                u.name,
                s.role,
                (s.otp_hash IS NOT NULL) AS "isChallenge",
                s.attempts,
                s.expires_at AS "expiresAt"
         FROM auth_sessions s
         JOIN users u ON u.id = s.user_id
         WHERE s.expires_at > now()
         ORDER BY s.expires_at DESC
         LIMIT 100`
      ),
      query(
        `SELECT COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE expires_at > now())::int AS active
         FROM security_rate_limits`
      ),
      query(
        `SELECT
           (SELECT COUNT(*)::int FROM users) AS users,
           (SELECT COUNT(*)::int FROM auth_sessions WHERE expires_at > now()) AS active_sessions,
           (SELECT COUNT(*)::int FROM security_rate_limits WHERE expires_at > now()) AS active_rate_limits,
           (SELECT COUNT(*)::int FROM subscriptions) AS subscriptions,
           (SELECT COUNT(*)::int FROM environmental_analyses) AS environmental_analyses,
           (SELECT COUNT(*)::int FROM risk_alerts) AS risk_alerts,
           (SELECT COUNT(*)::int FROM notification_deliveries) AS notification_deliveries,
           (SELECT COUNT(*)::int FROM system_settings) AS system_settings,
           (SELECT COUNT(*)::int FROM audit_logs) AS audit_logs`
      ),
      query(
        `SELECT analysis_type AS "analysisType", status, COUNT(*)::int AS count
         FROM environmental_analyses
         GROUP BY analysis_type, status
         ORDER BY analysis_type, status`
      ),
      getRecentAnalyses({ limit: 40 }),
      query(
        `SELECT d.id,
                d.alert_id AS "alertId",
                d.recipient_email AS "recipientEmail",
                d.channel,
                d.status,
                d.error_message AS "errorMessage",
                d.attempted_at AS "attemptedAt",
                d.delivered_at AS "deliveredAt",
                a.hazard_type AS "hazardType",
                a.district
         FROM notification_deliveries d
         LEFT JOIN risk_alerts a ON a.id = d.alert_id
         ORDER BY d.attempted_at DESC
         LIMIT 80`
      ),
      getNotificationDeliveryTotals(),
    ]);
    const dbLatencyMs = Date.now() - dbStart;

    const services = {
      database: { connected: true, latencyMs: dbLatencyMs },
      email: {
        configured: Boolean(
          (process.env.EMAIL_USER?.trim() && process.env.EMAIL_APP_PASSWORD?.trim()) ||
            process.env.SMTP_HOST?.trim()
        ),
        provider: process.env.SMTP_HOST?.trim() ? 'Custom SMTP' : 'Nodemailer (Gmail)',
      },
      anthropicAi: { configured: Boolean(process.env.ANTHROPIC_API_KEY?.trim()) },
      sentinelHub: {
        configured: Boolean(
          process.env.SENTINEL_CLIENT_ID?.trim() && process.env.SENTINEL_CLIENT_SECRET?.trim()
        ),
      },
      openTopography: { configured: Boolean(process.env.OPENTOPOGRAPHY_API_KEY?.trim()) },
      mapbox: { configured: Boolean(process.env.NEXT_PUBLIC_MAPBOX_TOKEN?.trim()) },
      cronScheduler: { configured: Boolean(process.env.CRON_SECRET?.trim()) },
      googleSheets: {
        configured: Boolean(
          process.env.GOOGLE_SHEETS_SCRIPT_URL?.trim() &&
            process.env.GOOGLE_SHEETS_SHARED_SECRET?.trim()
        ),
      },
    };

    const sessions = sessionsRes.rows.map((r) => ({
      sessionId: String(r.sessionId),
      sessionPreview: String(r.sessionId).slice(0, 10),
      userId: String(r.userId),
      email: String(r.email),
      name: String(r.name),
      role: String(r.role),
      isChallenge: Boolean(r.isChallenge),
      attempts: Number(r.attempts ?? 0),
      expiresAt: r.expiresAt ? new Date(r.expiresAt).toISOString() : null,
      isCurrentUser: String(r.userId) === access.user.id,
    }));

    const deliveries = deliveriesRes.rows.map((r) => ({
      id: Number(r.id),
      alertId: String(r.alertId),
      recipientEmail: String(r.recipientEmail),
      channel: String(r.channel),
      status: String(r.status),
      errorMessage: r.errorMessage ? String(r.errorMessage) : null,
      attemptedAt: r.attemptedAt ? new Date(r.attemptedAt).toISOString() : null,
      deliveredAt: r.deliveredAt ? new Date(r.deliveredAt).toISOString() : null,
      hazardType: r.hazardType ? String(r.hazardType) : null,
      district: r.district ? String(r.district) : null,
    }));

    return NextResponse.json({
      services,
      tableCounts: tableCountsRes.rows[0] ?? {},
      sessions,
      rateLimits: {
        total: Number(rateLimitRes.rows[0]?.total ?? 0),
        active: Number(rateLimitRes.rows[0]?.active ?? 0),
      },
      analysisSummary: analysisSummaryRes.rows,
      recentAnalyses,
      deliveries,
      deliveryTotals,
    });
  } catch (error) {
    console.error('[API Admin Maintenance GET]', error);
    return NextResponse.json({ error: 'Failed to load maintenance telemetry' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const access = await authorize(request, ['admin']);
    if (access.error) return access.error;

    const body = await request.json().catch(() => null);
    const action = typeof body?.action === 'string' ? body.action : '';

    if (action === 'revoke_session') {
      const sessionId = typeof body?.sessionId === 'string' ? body.sessionId : '';
      if (!sessionId) {
        return NextResponse.json({ error: 'sessionId is required' }, { status: 400 });
      }
      const res = await query(
        `DELETE FROM auth_sessions
         WHERE token_hash = $1 AND user_id <> $2
         RETURNING user_id`,
        [sessionId, access.user.id]
      );
      if (res.rows.length === 0) {
        return NextResponse.json(
          { error: 'Session not found or belongs to your active admin account' },
          { status: 400 }
        );
      }
      await saveAuditLog('maintenance_action', {
        user: access.user.email,
        action: 'revoke_session',
        details: `Administrator revoked an active session (${sessionId.slice(0, 10)}…).`,
        time: new Date().toISOString(),
      });
      return NextResponse.json({ message: 'Session revoked successfully' });
    }

    if (action === 'purge_expired_sessions') {
      const res = await query(`DELETE FROM auth_sessions WHERE expires_at <= now()`);
      const count = res.rowCount ?? 0;
      await saveAuditLog('maintenance_action', {
        user: access.user.email,
        action: 'purge_expired_sessions',
        removed: count,
        details: `Purged ${count} expired auth session(s).`,
        time: new Date().toISOString(),
      });
      return NextResponse.json({ removed: count, message: `Purged ${count} expired session(s)` });
    }

    if (action === 'clear_rate_limits') {
      const res = await query(`DELETE FROM security_rate_limits`);
      const count = res.rowCount ?? 0;
      await saveAuditLog('maintenance_action', {
        user: access.user.email,
        action: 'clear_rate_limits',
        removed: count,
        details: `Cleared ${count} rate-limit bucket(s) to reset lockouts.`,
        time: new Date().toISOString(),
      });
      return NextResponse.json({
        removed: count,
        message: `Cleared ${count} rate-limit bucket(s)`,
      });
    }

    if (action === 'prune_analyses') {
      const days = Number(body?.olderThanDays ?? 30);
      if (!Number.isInteger(days) || days < 7 || days > 3650) {
        return NextResponse.json(
          { error: 'olderThanDays must be an integer between 7 and 3650' },
          { status: 400 }
        );
      }
      const res = await query(
        `DELETE FROM environmental_analyses
         WHERE generated_at < now() - ($1 * interval '1 day')`,
        [days]
      );
      const count = res.rowCount ?? 0;
      await saveAuditLog('maintenance_action', {
        user: access.user.email,
        action: 'prune_analyses',
        olderThanDays: days,
        removed: count,
        details: `Pruned ${count} environmental analysis record(s) older than ${days} days.`,
        time: new Date().toISOString(),
      });
      return NextResponse.json({
        removed: count,
        message: `Pruned ${count} analysis record(s) older than ${days} days`,
      });
    }

    if (action === 'prune_audit_logs') {
      const days = Number(body?.olderThanDays ?? 90);
      if (!Number.isInteger(days) || days < 30 || days > 3650) {
        return NextResponse.json(
          { error: 'olderThanDays must be an integer between 30 and 3650' },
          { status: 400 }
        );
      }
      const res = await query(
        `DELETE FROM audit_logs
         WHERE (data->>'time') IS NOT NULL
           AND (data->>'time')::timestamptz < now() - ($1 * interval '1 day')`,
        [days]
      );
      const count = res.rowCount ?? 0;
      await saveAuditLog('maintenance_action', {
        user: access.user.email,
        action: 'prune_audit_logs',
        olderThanDays: days,
        removed: count,
        details: `Pruned ${count} audit log event(s) older than ${days} days.`,
        time: new Date().toISOString(),
      });
      return NextResponse.json({
        removed: count,
        message: `Pruned ${count} audit log event(s) older than ${days} days`,
      });
    }

    if (action === 'send_test_email') {
      const targetEmail =
        typeof body?.toEmail === 'string' && /^[^<>\s@]+@[^<>\s@]+\.[^<>\s@]+$/.test(body.toEmail.trim())
          ? body.toEmail.trim().toLowerCase()
          : access.user.email;
      const result = await sendAdminTestEmail(targetEmail);
      await saveAuditLog('maintenance_action', {
        user: access.user.email,
        action: 'send_test_email',
        targetEmail,
        success: result.ok,
        details: result.ok
          ? `Sent diagnostic test email to ${targetEmail}.`
          : `Diagnostic test email to ${targetEmail} failed: ${result.error || 'unknown error'}.`,
        time: new Date().toISOString(),
      });
      if (!result.ok) {
        return NextResponse.json(
          { error: result.error || 'Failed to send test email' },
          { status: 503 }
        );
      }
      return NextResponse.json({ message: `Diagnostic test email sent to ${targetEmail}` });
    }

    if (action === 'dispatch_approved_alerts') {
      const config = await getSystemConfig();
      const approvedAlerts = await getAllAlerts({ reviewStatus: 'approved', limit: 100 });
      const subscriptions = await getActiveSubscriptions();
      const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

      let publishedAlerts = 0;
      let skippedStaleAlerts = 0;
      let sent = 0;
      let failed = 0;
      let skippedDuplicate = 0;
      let skippedIneligible = 0;

      for (const alert of approvedAlerts) {
        const freshness = isAlertFreshForPublication(alert, new Date(), config.maxDataLagDays);
        if (!freshness.fresh) {
          skippedStaleAlerts++;
          continue;
        }
        const sentDedupeKeys = await getSentDedupeKeysForAlert(alert.id);
        const delivery = await deliverApprovedAlertNotifications(alert, subscriptions, {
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

        await markAlertPublished(alert.id);
        publishedAlerts++;
        sent += delivery.sent;
        failed += delivery.failed;
        skippedDuplicate += delivery.skippedDuplicate;
        skippedIneligible += delivery.skippedIneligible;
      }

      await saveAuditLog('manual_notification_dispatch', {
        user: access.user.email,
        approvedAlertsChecked: approvedAlerts.length,
        publishedAlerts,
        skippedStaleAlerts,
        sent,
        failed,
        skippedDuplicate,
        skippedIneligible,
        details: `Admin dispatched ${publishedAlerts} approved alert(s): ${sent} sent, ${failed} failed, ${skippedStaleAlerts} skipped stale.`,
        time: new Date().toISOString(),
      });

      return NextResponse.json({
        approvedAlertsChecked: approvedAlerts.length,
        publishedAlerts,
        skippedStaleAlerts,
        sent,
        failed,
        skippedDuplicate,
        skippedIneligible,
        message:
          approvedAlerts.length === 0
            ? 'No analyst-approved alerts awaiting dispatch.'
            : `Dispatched ${publishedAlerts} alert(s) · sent: ${sent}, failed: ${failed}, stale skipped: ${skippedStaleAlerts}`,
      });
    }

    return NextResponse.json({ error: 'Unsupported maintenance action' }, { status: 400 });
  } catch (error) {
    console.error('[API Admin Maintenance POST]', error);
    return NextResponse.json({ error: 'Maintenance operation failed' }, { status: 500 });
  }
}
