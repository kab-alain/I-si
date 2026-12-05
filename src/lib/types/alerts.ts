/**
 * Environmental Risk Alert & Review Workflow Types (FR08).
 *
 * Explicitly distinguishes:
 *  - `analysisType`: current provisional assessment (`assessment`) vs experimental future prediction (`prediction`)
 *  - `reviewStatus`: unreviewed candidate (`pending_review`), analyst-reviewed (`approved` | `rejected`),
 *    and publicly published/delivered (`published`).
 */

export type AlertType = 'flood' | 'drought';
export type AlertAnalysisType = 'assessment' | 'prediction';
export type AlertSeverity = 'warning' | 'critical';
export type AlertReviewStatus = 'pending_review' | 'approved' | 'rejected' | 'published';

export interface AlertDeliverySummary {
  sent: number;
  failed: number;
  skippedDuplicate: number;
  skippedIneligible: number;
}

export interface RiskAlert {
  id: string;
  analysisId?: number | null;
  analysisType: AlertAnalysisType;
  type: AlertType;
  severity: AlertSeverity;
  score: number; // 0-100 scale
  threshold: number;
  method?: string;
  horizonDays?: number | null;
  targetWindow?: { from: string; to: string } | null;
  targetAt?: string | null;
  dataFreshnessAsOf?: string | null;
  district?: string | null;
  message: string;
  sourceSummary?: string | null;
  contributingFactors?: Array<{ name: string; value: string; source?: string }> | null;
  limitations?: string[] | null;
  location: {
    lat: number;
    lon: number;
    label?: string;
  };
  reviewStatus: AlertReviewStatus;
  createdByEmail?: string | null;
  reviewedByEmail?: string | null;
  reviewedAt?: string | null;
  reviewNotes?: string | null;
  publishedAt?: string | null;
  dedupeKey?: string;
  createdAt: string;
  acknowledged: boolean;
  acknowledgedBy?: string | null;
  acknowledgedAt?: string | null;
  deliverySummary?: AlertDeliverySummary;
}

export interface AlertThresholds {
  flood: number; // 0-100 scale
  drought: number;
}

export const DEFAULT_ALERT_THRESHOLDS: AlertThresholds = {
  flood: 80,
  drought: 75,
};

export interface AlertEvaluationInput {
  lat: number;
  lon: number;
  floodScore: number | null; // 0-1 scale (null = unavailable)
  droughtScore: number | null; // 0-1 scale (null = unavailable)
  analysisId?: number | null;
  analysisType?: AlertAnalysisType;
  method?: string;
  horizonDays?: number | null;
  targetWindow?: { from: string; to: string } | null;
  dataFreshnessAsOf?: string | null;
  isStale?: boolean;
  district?: string | null;
  locationLabel?: string;
  sourceSummary?: string | null;
  contributingFactors?: Array<{ name: string; value: string; source?: string }> | null;
  limitations?: string[] | null;
  userEmail?: string;
}
