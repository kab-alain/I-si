/**
 * Environmental Risk Notification Workflow & Eligibility Engine (FR08).
 *
 * Implements the Analyst review & approval gate before any public notification
 * is published or emailed, enforces subscriber preferences, spatial proximity,
 * data freshness, delivery cadence, duplicate suppression, and failure tracking.
 */

import { calculateDistance } from '@/lib/utils/geo-utils';
import { canReviewAlerts } from '@/lib/auth/permissions';
import type { AlertReviewStatus, RiskAlert } from '@/lib/types/alerts';
import type { EmailSubscription, WeatherAlertForEmail } from '@/lib/types/notifications';
import type { UserRole } from '@/lib/types/user';

export type DeliveryChannel = 'email' | 'in_app';
export type DeliveryStatus =
  | 'pending'
  | 'sent'
  | 'failed'
  | 'skipped_duplicate'
  | 'skipped_ineligible';

export interface NotificationDeliveryRecord {
  alertId: string;
  subscriptionId: string | null;
  recipientEmail: string;
  channel: DeliveryChannel;
  status: DeliveryStatus;
  dedupeKey: string;
  approvedBy?: string | null;
  errorMessage?: string | null;
  attemptedAt: string;
  deliveredAt?: string | null;
}

export interface EligibilityDecision {
  eligible: boolean;
  status: 'eligible' | 'skipped_duplicate' | 'skipped_ineligible';
  reason: string;
  dedupeKey: string;
  distanceKm: number;
}

const SEVERITY_RANK: Record<string, number> = {
  low: 1,
  moderate: 2,
  high: 3,
  extreme: 4,
};

export function alertSeverityToNotificationLevel(
  severity: RiskAlert['severity']
): 'high' | 'extreme' {
  return severity === 'critical' ? 'extreme' : 'high';
}

export function buildDeliveryDedupeKey(
  alertId: string,
  recipientEmail: string,
  channel: DeliveryChannel = 'email'
): string {
  return `${alertId}:${recipientEmail.trim().toLowerCase()}:${channel}`;
}

/**
 * Enforce the authorized review & publication state machine:
 * - Only `analyst` or `admin` can transition `pending_review -> approved | rejected`.
 * - Only `approved` alerts can transition to `published` (by `analyst`, `admin`, or `cron`).
 * - Unreviewed (`pending_review`) and `rejected` alerts can NEVER be published.
 */
export function canTransitionAlertReview(
  currentStatus: AlertReviewStatus,
  targetStatus: AlertReviewStatus,
  actorRole: UserRole | 'cron' | string
): { allowed: boolean; reason?: string } {
  if (targetStatus === 'approved' || targetStatus === 'rejected') {
    if (actorRole === 'cron' || !canReviewAlerts(actorRole)) {
      return {
        allowed: false,
        reason: 'Only an authorized Analyst or Admin can review and approve environmental risk alerts.',
      };
    }
    if (currentStatus !== 'pending_review') {
      return {
        allowed: false,
        reason: `Alert is already '${currentStatus}' and cannot transition to '${targetStatus}'.`,
      };
    }
    return { allowed: true };
  }

  if (targetStatus === 'published') {
    if (actorRole !== 'cron' && !canReviewAlerts(actorRole)) {
      return {
        allowed: false,
        reason: 'Only an authorized Analyst, Admin, or scheduled delivery job can publish approved notifications.',
      };
    }
    if (currentStatus !== 'approved') {
      return {
        allowed: false,
        reason:
          currentStatus === 'published'
            ? 'Alert has already been published.'
            : `Alert must be approved by an Analyst before publication (current status: '${currentStatus}').`,
      };
    }
    return { allowed: true };
  }

  return { allowed: false, reason: `Unsupported review transition to '${targetStatus}'.` };
}

/**
 * Verify that an approved alert is still fresh before publishing/delivering notifications.
 * - Assessment alerts must be created within the last 72 hours and observed within `maxDataLagDays`.
 * - Prediction alerts must not have an expired target window (`targetWindow.to >= today`).
 */
export function isAlertFreshForPublication(
  alert: RiskAlert,
  now: Date = new Date(),
  maxDataLagDays = 10
): { fresh: boolean; reason?: string } {
  const createdMs = new Date(alert.createdAt).getTime();
  if (!Number.isFinite(createdMs)) {
    return { fresh: false, reason: 'Alert creation timestamp is invalid.' };
  }

  if (alert.analysisType === 'prediction') {
    if (alert.targetWindow?.to) {
      const targetEndMs = new Date(`${alert.targetWindow.to}T23:59:59.999Z`).getTime();
      if (Number.isFinite(targetEndMs) && targetEndMs < now.getTime()) {
        return {
          fresh: false,
          reason: `Prediction target window ended on ${alert.targetWindow.to}.`,
        };
      }
    }
    return { fresh: true };
  }

  // Current assessment freshness checks
  const ageHours = (now.getTime() - createdMs) / (1000 * 60 * 60);
  if (ageHours > 72) {
    return {
      fresh: false,
      reason: `Current assessment alert is ${Math.round(ageHours)} hours old (exceeds 72-hour publication limit).`,
    };
  }

  if (alert.dataFreshnessAsOf) {
    const obsMs = new Date(`${alert.dataFreshnessAsOf}T00:00:00.000Z`).getTime();
    if (Number.isFinite(obsMs)) {
      const lagDays = (now.getTime() - obsMs) / (1000 * 60 * 60 * 24);
      if (lagDays > maxDataLagDays) {
        return {
          fresh: false,
          reason: `Underlying observation date (${alert.dataFreshnessAsOf}) exceeds ${maxDataLagDays}-day freshness threshold.`,
        };
      }
    }
  }

  return { fresh: true };
}

/**
 * Determine whether a subscriber is eligible to receive an analyst-approved alert.
 */
export function evaluateSubscriberEligibility(
  alert: RiskAlert,
  subscription: EmailSubscription,
  options: {
    notificationRadiusKm?: number;
    existingDedupeKeys?: ReadonlySet<string>;
    channel?: DeliveryChannel;
    now?: Date;
  } = {}
): EligibilityDecision {
  const channel = options.channel ?? 'email';
  const radiusKm = options.notificationRadiusKm ?? 35;
  const now = options.now ?? new Date();
  const dedupeKey = buildDeliveryDedupeKey(alert.id, subscription.email, channel);
  const distanceKm = calculateDistance(alert.location, subscription.coordinates);

  // 1. Approval gate
  if (alert.reviewStatus !== 'approved' && alert.reviewStatus !== 'published') {
    return {
      eligible: false,
      status: 'skipped_ineligible',
      reason: `Alert is '${alert.reviewStatus}' and has not been approved by an Analyst.`,
      dedupeKey,
      distanceKm,
    };
  }

  // 2. Duplicate delivery check
  if (options.existingDedupeKeys?.has(dedupeKey)) {
    return {
      eligible: false,
      status: 'skipped_duplicate',
      reason: 'Notification was already delivered for this alert and recipient.',
      dedupeKey,
      distanceKm,
    };
  }

  // 3. Verified active subscription check
  if (!subscription.isActive) {
    return {
      eligible: false,
      status: 'skipped_ineligible',
      reason: 'Subscription is unverified or inactive.',
      dedupeKey,
      distanceKm,
    };
  }

  // 4. Supported hazard preference match
  const eventTypes = subscription.preferences?.eventTypes;
  const wantsHazard =
    alert.type === 'flood'
      ? Boolean(eventTypes?.flood || eventTypes?.heavyRain)
      : Boolean(eventTypes?.drought);
  if (!wantsHazard) {
    return {
      eligible: false,
      status: 'skipped_ineligible',
      reason: `Subscriber disabled '${alert.type}' notifications.`,
      dedupeKey,
      distanceKm,
    };
  }

  // 5. Severity preference match
  const alertLevel = alertSeverityToNotificationLevel(alert.severity);
  const minLevel = subscription.preferences?.minSeverity ?? 'moderate';
  if ((SEVERITY_RANK[alertLevel] ?? 0) < (SEVERITY_RANK[minLevel] ?? 2)) {
    return {
      eligible: false,
      status: 'skipped_ineligible',
      reason: `Alert severity (${alertLevel}) is below subscriber minimum (${minLevel}).`,
      dedupeKey,
      distanceKm,
    };
  }

  // 6. Spatial relevance (same district OR within configured radius)
  const alertDistrict = alert.district?.trim().toLowerCase();
  const subLocation = subscription.location?.trim().toLowerCase();
  const districtMatches = Boolean(alertDistrict && subLocation && subLocation.includes(alertDistrict));
  if (!districtMatches && distanceKm > radiusKm) {
    return {
      eligible: false,
      status: 'skipped_ineligible',
      reason: `Subscriber location is ${distanceKm.toFixed(1)} km away (exceeds ${radiusKm} km radius).`,
      dedupeKey,
      distanceKm,
    };
  }

  // 7. Cadence / frequency guard (prevents rapid repeat emails for daily/weekly subscribers)
  if (subscription.lastNotified && subscription.preferences?.frequency !== 'immediate') {
    const lastMs = new Date(subscription.lastNotified).getTime();
    if (Number.isFinite(lastMs)) {
      const hoursSince = (now.getTime() - lastMs) / (1000 * 60 * 60);
      const minHours = subscription.preferences.frequency === 'weekly' ? 24 * 7 : 24;
      if (hoursSince < minHours) {
        return {
          eligible: false,
          status: 'skipped_ineligible',
          reason: `Respecting ${subscription.preferences.frequency} cadence (${hoursSince.toFixed(1)}h since last notification).`,
          dedupeKey,
          distanceKm,
        };
      }
    }
  }

  return {
    eligible: true,
    status: 'eligible',
    reason: 'Verified subscriber matches hazard, severity, location, and cadence criteria.',
    dedupeKey,
    distanceKm,
  };
}

/**
 * Convert an analyst-approved RiskAlert into an email-ready indicative advisory item
 * without impersonating official Meteo Rwanda forecasts or national warnings.
 */
export function toIndicativeEmailAlert(alert: RiskAlert): WeatherAlertForEmail {
  const kindLabel =
    alert.analysisType === 'prediction'
      ? `Experimental ${alert.horizonDays ?? (alert.type === 'flood' ? 7 : 30)}-Day ${alert.type === 'flood' ? 'Flood' : 'Drought'} Indicator`
      : `Current ${alert.type === 'flood' ? 'Flood' : 'Drought'} Screening Indicator`;

  const reviewerLine = alert.reviewedByEmail
    ? `Reviewed & approved by ISI Analyst (${alert.reviewedByEmail}).`
    : 'Reviewed & approved by an authorized ISI Analyst.';

  const sourceLine = alert.sourceSummary ? ` Data source: ${alert.sourceSummary}.` : '';
  const windowLine =
    alert.analysisType === 'prediction' && alert.targetWindow
      ? ` Target window: ${alert.targetWindow.from} to ${alert.targetWindow.to}.`
      : alert.dataFreshnessAsOf
        ? ` Observations through: ${alert.dataFreshnessAsOf}.`
        : '';

  return {
    type: alert.type,
    severity: alertSeverityToNotificationLevel(alert.severity),
    event: `${kindLabel} (${alert.score}/100)`,
    description: `${alert.message} ${reviewerLine}${windowLine}${sourceLine}`,
    startDate: alert.targetWindow?.from ?? alert.createdAt,
    endDate: alert.targetWindow?.to ?? undefined,
    recommendations: [
      'Consult Meteo Rwanda for official weather forecasts and national competent authorities for official disaster warnings or emergency instructions.',
      'Use this indicative ISI research notification alongside local ground observations and district adaptation plans.',
    ],
  };
}

export interface DeliveryExecutionResult {
  sent: number;
  failed: number;
  skippedDuplicate: number;
  skippedIneligible: number;
  records: NotificationDeliveryRecord[];
}

/**
 * Execute controlled delivery of an analyst-approved alert across verified subscriptions,
 * recording every delivery outcome (`sent`, `failed`, `skipped_duplicate`, `skipped_ineligible`).
 */
export async function deliverApprovedAlertNotifications(
  alert: RiskAlert,
  subscriptions: EmailSubscription[],
  deps: {
    approvedByUserId?: string | null;
    notificationRadiusKm?: number;
    existingDedupeKeys?: ReadonlySet<string>;
    now?: Date;
    sendEmail: (subscription: EmailSubscription, emailAlert: WeatherAlertForEmail) => Promise<boolean>;
    recordDelivery: (record: NotificationDeliveryRecord) => Promise<void>;
    markLastNotified: (subscriptionId: string) => Promise<void>;
  }
): Promise<DeliveryExecutionResult> {
  const now = deps.now ?? new Date();
  const seenKeys = new Set<string>(deps.existingDedupeKeys ?? []);
  const emailAlert = toIndicativeEmailAlert(alert);

  const result: DeliveryExecutionResult = {
    sent: 0,
    failed: 0,
    skippedDuplicate: 0,
    skippedIneligible: 0,
    records: [],
  };

  for (const subscription of subscriptions) {
    const decision = evaluateSubscriberEligibility(alert, subscription, {
      notificationRadiusKm: deps.notificationRadiusKm,
      existingDedupeKeys: seenKeys,
      channel: 'email',
      now,
    });

    if (!decision.eligible) {
      const skipStatus: DeliveryStatus =
        decision.status === 'skipped_duplicate' ? 'skipped_duplicate' : 'skipped_ineligible';
      if (skipStatus === 'skipped_duplicate') {
        result.skippedDuplicate++;
      } else {
        result.skippedIneligible++;
      }
      const record: NotificationDeliveryRecord = {
        alertId: alert.id,
        subscriptionId: subscription.id,
        recipientEmail: subscription.email,
        channel: 'email',
        status: skipStatus,
        dedupeKey: decision.dedupeKey,
        approvedBy: deps.approvedByUserId ?? null,
        errorMessage: decision.reason,
        attemptedAt: now.toISOString(),
        deliveredAt: null,
      };
      result.records.push(record);
      continue;
    }

    seenKeys.add(decision.dedupeKey);
    try {
      const ok = await deps.sendEmail(subscription, emailAlert);
      const record: NotificationDeliveryRecord = {
        alertId: alert.id,
        subscriptionId: subscription.id,
        recipientEmail: subscription.email,
        channel: 'email',
        status: ok ? 'sent' : 'failed',
        dedupeKey: decision.dedupeKey,
        approvedBy: deps.approvedByUserId ?? null,
        errorMessage: ok ? null : 'Email transport returned unsuccessful delivery status.',
        attemptedAt: now.toISOString(),
        deliveredAt: ok ? new Date().toISOString() : null,
      };
      await deps.recordDelivery(record);
      result.records.push(record);

      if (ok) {
        await deps.markLastNotified(subscription.id);
        result.sent++;
      } else {
        result.failed++;
      }
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : 'Notification delivery failed';
      const record: NotificationDeliveryRecord = {
        alertId: alert.id,
        subscriptionId: subscription.id,
        recipientEmail: subscription.email,
        channel: 'email',
        status: 'failed',
        dedupeKey: decision.dedupeKey,
        approvedBy: deps.approvedByUserId ?? null,
        errorMessage: errMsg,
        attemptedAt: now.toISOString(),
        deliveredAt: null,
      };
      await deps.recordDelivery(record);
      result.records.push(record);
      result.failed++;
    }
  }

  return result;
}
