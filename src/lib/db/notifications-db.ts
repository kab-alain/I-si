/**
 * PostgreSQL persistence for Notification Delivery Tracking (`notification_deliveries`).
 *
 * Maps the Chapter 3 logical `notifications` entity, linking each delivery attempt
 * to an analyst-approved `risk_alerts` record, subscriber record, channel, status,
 * approving user, and database-enforced `dedupe_key` uniqueness.
 */

import { query } from './postgres';
import type { NotificationDeliveryRecord } from '@/lib/alerts/notification-workflow';

export async function getSentDedupeKeysForAlert(alertId: string): Promise<Set<string>> {
  const res = await query(
    `SELECT dedupe_key FROM notification_deliveries
     WHERE alert_id = $1 AND status = 'sent'`,
    [alertId]
  );
  return new Set(res.rows.map((r: { dedupe_key: string }) => r.dedupe_key));
}

export async function recordNotificationDelivery(
  record: NotificationDeliveryRecord
): Promise<void> {
  await query(
    `INSERT INTO notification_deliveries (
       alert_id, subscription_id, recipient_email, channel, status,
       dedupe_key, approved_by, error_message, attempted_at, delivered_at
     )
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
     ON CONFLICT (dedupe_key) DO UPDATE SET
       status = CASE
         WHEN notification_deliveries.status = 'sent' THEN 'sent'
         ELSE EXCLUDED.status
       END,
       error_message = CASE
         WHEN notification_deliveries.status = 'sent' THEN notification_deliveries.error_message
         ELSE EXCLUDED.error_message
       END,
       attempted_at = EXCLUDED.attempted_at,
       delivered_at = COALESCE(notification_deliveries.delivered_at, EXCLUDED.delivered_at)`,
    [
      record.alertId,
      record.subscriptionId,
      record.recipientEmail.toLowerCase().trim(),
      record.channel,
      record.status,
      record.dedupeKey,
      record.approvedBy ?? null,
      record.errorMessage ?? null,
      record.attemptedAt,
      record.deliveredAt ?? null,
    ]
  );
}

export async function getNotificationDeliveryTotals(): Promise<{
  total: number;
  sent: number;
  failed: number;
  skippedDuplicate: number;
  skippedIneligible: number;
}> {
  const res = await query(
    `SELECT
       COUNT(*)::int AS total,
       COUNT(*) FILTER (WHERE status = 'sent')::int AS sent,
       COUNT(*) FILTER (WHERE status = 'failed')::int AS failed,
       COUNT(*) FILTER (WHERE status = 'skipped_duplicate')::int AS "skippedDuplicate",
       COUNT(*) FILTER (WHERE status = 'skipped_ineligible')::int AS "skippedIneligible"
     FROM notification_deliveries`
  );
  const row = res.rows[0] ?? {};
  return {
    total: Number(row.total ?? 0),
    sent: Number(row.sent ?? 0),
    failed: Number(row.failed ?? 0),
    skippedDuplicate: Number(row.skippedDuplicate ?? 0),
    skippedIneligible: Number(row.skippedIneligible ?? 0),
  };
}
