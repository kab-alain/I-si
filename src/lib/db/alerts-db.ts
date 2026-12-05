/**
 * PostgreSQL-backed Environmental Risk Alerts Storage (FR08).
 *
 * Replaces legacy flat-file `data/alerts.json` persistence with relational
 * PostgreSQL storage (`risk_alerts`), linking alerts to `environmental_analyses`,
 * `users` (creator and reviewing analyst), and `notification_deliveries`.
 */

import { query } from './postgres';
import type { AlertReviewStatus, RiskAlert } from '@/lib/types/alerts';

interface DbAlertRow {
  id: string;
  analysis_id: string | number | null;
  analysis_type: 'assessment' | 'prediction';
  hazard_type: 'flood' | 'drought';
  severity: 'warning' | 'critical';
  score: number;
  threshold: number;
  method: string | null;
  horizon_days: number | null;
  target_from: string | Date | null;
  target_to: string | Date | null;
  target_at: string | Date | null;
  data_freshness_as_of: string | Date | null;
  district: string | null;
  lat: number;
  lon: number;
  location_label: string | null;
  message: string;
  source_summary: string | null;
  contributing_factors: unknown;
  limitations: unknown;
  review_status: AlertReviewStatus;
  created_by_email: string | null;
  reviewed_by_email: string | null;
  reviewed_at: string | Date | null;
  review_notes: string | null;
  published_at: string | Date | null;
  acknowledged: boolean;
  acknowledged_by: string | null;
  acknowledged_at: string | Date | null;
  dedupe_key: string | null;
  created_at: string | Date;
  sent_count?: string | number;
  failed_count?: string | number;
  skipped_duplicate_count?: string | number;
  skipped_ineligible_count?: string | number;
}

function toIsoDate(value: string | Date | null | undefined): string | null {
  if (!value) return null;
  if (typeof value === 'string') return value.slice(0, 10);
  // node-postgres parses PostgreSQL DATE columns into local-midnight Date instances.
  // Formatting with local calendar parts preserves the exact YYYY-MM-DD date in positive UTC offsets (e.g. CAT UTC+2).
  const y = value.getFullYear();
  const m = String(value.getMonth() + 1).padStart(2, '0');
  const d = String(value.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function toIsoTimestamp(value: string | Date | null | undefined): string | null {
  if (!value) return null;
  return new Date(value).toISOString();
}

function mapAlertRow(row: DbAlertRow): RiskAlert {
  const from = toIsoDate(row.target_from);
  const to = toIsoDate(row.target_to);

  return {
    id: row.id,
    analysisId: row.analysis_id != null ? Number(row.analysis_id) : null,
    analysisType: row.analysis_type,
    type: row.hazard_type,
    severity: row.severity,
    score: Number(row.score),
    threshold: Number(row.threshold),
    method: row.method ?? undefined,
    horizonDays: row.horizon_days != null ? Number(row.horizon_days) : null,
    targetWindow: from && to ? { from, to } : null,
    targetAt: toIsoTimestamp(row.target_at),
    dataFreshnessAsOf: toIsoDate(row.data_freshness_as_of),
    district: row.district,
    message: row.message,
    sourceSummary: row.source_summary,
    contributingFactors: Array.isArray(row.contributing_factors)
      ? (row.contributing_factors as RiskAlert['contributingFactors'])
      : null,
    limitations: Array.isArray(row.limitations) ? (row.limitations as string[]) : null,
    location: {
      lat: Number(row.lat),
      lon: Number(row.lon),
      label: row.location_label ?? undefined,
    },
    reviewStatus: row.review_status,
    createdByEmail: row.created_by_email,
    reviewedByEmail: row.reviewed_by_email,
    reviewedAt: toIsoTimestamp(row.reviewed_at),
    reviewNotes: row.review_notes,
    publishedAt: toIsoTimestamp(row.published_at),
    dedupeKey: row.dedupe_key ?? undefined,
    createdAt: toIsoTimestamp(row.created_at) ?? new Date().toISOString(),
    acknowledged: Boolean(row.acknowledged),
    acknowledgedBy: row.acknowledged_by,
    acknowledgedAt: toIsoTimestamp(row.acknowledged_at),
    deliverySummary:
      row.sent_count !== undefined
        ? {
            sent: Number(row.sent_count || 0),
            failed: Number(row.failed_count || 0),
            skippedDuplicate: Number(row.skipped_duplicate_count || 0),
            skippedIneligible: Number(row.skipped_ineligible_count || 0),
          }
        : undefined,
  };
}

const ALERT_SELECT_WITH_DELIVERIES = `
  SELECT a.*,
         COALESCE(d.sent_count, 0) AS sent_count,
         COALESCE(d.failed_count, 0) AS failed_count,
         COALESCE(d.skipped_duplicate_count, 0) AS skipped_duplicate_count,
         COALESCE(d.skipped_ineligible_count, 0) AS skipped_ineligible_count
  FROM risk_alerts a
  LEFT JOIN (
    SELECT alert_id,
           COUNT(*) FILTER (WHERE status = 'sent') AS sent_count,
           COUNT(*) FILTER (WHERE status = 'failed') AS failed_count,
           COUNT(*) FILTER (WHERE status = 'skipped_duplicate') AS skipped_duplicate_count,
           COUNT(*) FILTER (WHERE status = 'skipped_ineligible') AS skipped_ineligible_count
    FROM notification_deliveries
    GROUP BY alert_id
  ) d ON d.alert_id = a.id
`;

export async function getAllAlerts(options?: {
  publicOnly?: boolean;
  reviewStatus?: AlertReviewStatus;
  limit?: number;
}): Promise<RiskAlert[]> {
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (options?.publicOnly) {
    conditions.push(`a.review_status IN ('approved', 'published')`);
  } else if (options?.reviewStatus) {
    params.push(options.reviewStatus);
    conditions.push(`a.review_status = $${params.length}`);
  }

  const limit = Math.max(1, Math.min(500, options?.limit ?? 200));
  params.push(limit);

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const res = await query(
    `${ALERT_SELECT_WITH_DELIVERIES}
     ${where}
     ORDER BY a.created_at DESC
     LIMIT $${params.length}`,
    params
  );

  return (res.rows as DbAlertRow[]).map(mapAlertRow);
}

export async function getAlertById(alertId: string): Promise<RiskAlert | null> {
  const res = await query(
    `${ALERT_SELECT_WITH_DELIVERIES}
     WHERE a.id = $1`,
    [alertId]
  );
  if (res.rows.length === 0) return null;
  return mapAlertRow(res.rows[0] as DbAlertRow);
}

/**
 * Save a candidate alert in `risk_alerts` with database-level deduplication on `dedupe_key`.
 */
export async function saveAlert(
  alert: RiskAlert,
  createdByUserId?: string | null
): Promise<{ alert: RiskAlert; created: boolean }> {
  const res = await query(
    `INSERT INTO risk_alerts (
       id, analysis_id, analysis_type, hazard_type, severity, score, threshold,
       method, horizon_days, target_from, target_to, target_at,
       data_freshness_as_of, district, lat, lon, location_label, message,
       source_summary, contributing_factors, limitations, review_status,
       created_by, created_by_email, dedupe_key, created_at, acknowledged
     )
     VALUES (
       $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27
     )
     ON CONFLICT (dedupe_key) DO NOTHING
     RETURNING *`,
    [
      alert.id,
      alert.analysisId ?? null,
      alert.analysisType,
      alert.type,
      alert.severity,
      alert.score,
      alert.threshold,
      alert.method ?? null,
      alert.horizonDays ?? null,
      alert.targetWindow?.from ?? null,
      alert.targetWindow?.to ?? null,
      alert.targetAt ?? null,
      alert.dataFreshnessAsOf ?? null,
      alert.district ?? null,
      alert.location.lat,
      alert.location.lon,
      alert.location.label ?? null,
      alert.message,
      alert.sourceSummary ?? null,
      alert.contributingFactors ? JSON.stringify(alert.contributingFactors) : null,
      alert.limitations ? JSON.stringify(alert.limitations) : null,
      alert.reviewStatus ?? 'pending_review',
      createdByUserId ?? null,
      alert.createdByEmail ?? null,
      alert.dedupeKey ?? null,
      alert.createdAt,
      alert.acknowledged,
    ]
  );

  if (res.rows.length > 0) {
    return { alert: mapAlertRow(res.rows[0] as DbAlertRow), created: true };
  }

  // Dedupe hit — return the existing alert record without creating a duplicate
  if (alert.dedupeKey) {
    const existing = await query(
      `${ALERT_SELECT_WITH_DELIVERIES} WHERE a.dedupe_key = $1`,
      [alert.dedupeKey]
    );
    if (existing.rows.length > 0) {
      return { alert: mapAlertRow(existing.rows[0] as DbAlertRow), created: false };
    }
  }

  return { alert, created: false };
}

/**
 * Authorized Analyst/Admin review decision (`pending_review` -> `approved` | `rejected`).
 */
export async function reviewAlert(
  alertId: string,
  decision: 'approved' | 'rejected',
  reviewer: { id: string; email: string },
  reviewNotes?: string
): Promise<RiskAlert | null> {
  const res = await query(
    `UPDATE risk_alerts
     SET review_status = $2,
         reviewed_by = $3,
         reviewed_by_email = $4,
         reviewed_at = CURRENT_TIMESTAMP,
         review_notes = $5
     WHERE id = $1 AND review_status = 'pending_review'
     RETURNING *`,
    [alertId, decision, reviewer.id, reviewer.email, reviewNotes?.trim() || null]
  );
  if (res.rows.length === 0) return null;
  return mapAlertRow(res.rows[0] as DbAlertRow);
}

/**
 * Mark an analyst-approved alert as published (`approved` -> `published`).
 */
export async function markAlertPublished(alertId: string): Promise<RiskAlert | null> {
  const res = await query(
    `UPDATE risk_alerts
     SET review_status = 'published',
         published_at = CURRENT_TIMESTAMP
     WHERE id = $1 AND review_status = 'approved'
     RETURNING *`,
    [alertId]
  );
  if (res.rows.length === 0) return null;
  return mapAlertRow(res.rows[0] as DbAlertRow);
}

export async function acknowledgeAlert(
  alertId: string,
  actorEmail?: string
): Promise<RiskAlert | null> {
  const res = await query(
    `UPDATE risk_alerts
     SET acknowledged = TRUE,
         acknowledged_by = COALESCE($2, acknowledged_by),
         acknowledged_at = CURRENT_TIMESTAMP
     WHERE id = $1
     RETURNING *`,
    [alertId, actorEmail ?? null]
  );
  if (res.rows.length === 0) return null;
  return mapAlertRow(res.rows[0] as DbAlertRow);
}

export async function deleteAlert(alertId: string): Promise<boolean> {
  const res = await query('DELETE FROM risk_alerts WHERE id = $1', [alertId]);
  return (res.rowCount ?? 0) > 0;
}
