/**
 * Indicative Environmental Risk Alert Engine (FR08).
 *
 * Generates indicative alert candidates (`reviewStatus: 'pending_review'`) ONLY from
 * valid, non-stale assessment (`ISI-hazard-screen-v1`) or experimental prediction
 * (`ISI-flood-predict-7d-v1`, `ISI-drought-predict-30d-v1`) outputs exceeding documented
 * thresholds. Never uses random generators or impersonates official warnings.
 */

import { randomUUID } from 'node:crypto';
import type {
  AlertEvaluationInput,
  AlertThresholds,
  RiskAlert,
} from '@/lib/types/alerts';
import { DEFAULT_ALERT_THRESHOLDS } from '@/lib/types/alerts';

function scoreToPercent(score: number): number {
  return score <= 1 ? Math.round(score * 100) : Math.round(score);
}

function isValidNormalizedScore(score: number | null | undefined): score is number {
  return typeof score === 'number' && Number.isFinite(score) && score >= 0 && score <= 1;
}

export function buildAlertDedupeKey(params: {
  analysisType: 'assessment' | 'prediction';
  type: 'flood' | 'drought';
  district?: string | null;
  lat: number;
  lon: number;
  windowKey: string;
}): string {
  const region = params.district
    ? params.district.trim().toLowerCase().replace(/\s+/g, '-')
    : `${params.lat.toFixed(2)}_${params.lon.toFixed(2)}`;
  return `${params.analysisType}:${params.type}:${region}:${params.windowKey}`;
}

/**
 * Evaluate valid risk scores against documented thresholds and produce
 * indicative candidate alerts awaiting authorized Analyst review.
 */
export function evaluateRiskAlerts(
  input: AlertEvaluationInput,
  thresholds: AlertThresholds = DEFAULT_ALERT_THRESHOLDS
): RiskAlert[] {
  // Never generate alerts from stale or invalid geographic coordinates
  if (
    input.isStale === true ||
    !Number.isFinite(input.lat) ||
    !Number.isFinite(input.lon) ||
    Math.abs(input.lat) > 90 ||
    Math.abs(input.lon) > 180
  ) {
    return [];
  }

  const alerts: RiskAlert[] = [];
  const now = new Date().toISOString();
  const todayKey = now.slice(0, 10);
  const analysisType = input.analysisType ?? 'assessment';
  const windowKey =
    analysisType === 'prediction' && input.targetWindow?.from && input.targetWindow?.to
      ? `${input.targetWindow.from}_${input.targetWindow.to}`
      : input.dataFreshnessAsOf ?? todayKey;

  const targetAt =
    analysisType === 'prediction' && input.targetWindow?.to
      ? `${input.targetWindow.to}T23:59:59.000Z`
      : null;

  const originTag =
    analysisType === 'prediction'
      ? `Experimental future prediction${input.horizonDays ? ` (${input.horizonDays}d horizon)` : ''}`
      : 'Current hazard assessment';

  const locText =
    input.locationLabel ??
    (input.district ? `${input.district} District` : `${input.lat.toFixed(4)}, ${input.lon.toFixed(4)}`);

  const disclaimer =
    'Indicative ISI research indicator pending analyst review — not an official Meteo Rwanda forecast or national warning.';

  if (isValidNormalizedScore(input.floodScore)) {
    const floodPercent = scoreToPercent(input.floodScore);
    if (floodPercent > thresholds.flood) {
      alerts.push({
        id: `alert_${randomUUID()}`,
        analysisId: input.analysisId ?? null,
        analysisType,
        type: 'flood',
        severity: floodPercent >= 90 ? 'critical' : 'warning',
        score: floodPercent,
        threshold: thresholds.flood,
        method: input.method,
        horizonDays: input.horizonDays ?? null,
        targetWindow: input.targetWindow ?? null,
        targetAt,
        dataFreshnessAsOf: input.dataFreshnessAsOf ?? null,
        district: input.district ?? null,
        message: `${originTag}: elevated flood indicator (${floodPercent}/100, threshold ${thresholds.flood}/100) for ${locText}. ${disclaimer}`,
        sourceSummary: input.sourceSummary ?? null,
        contributingFactors: input.contributingFactors ?? null,
        limitations: input.limitations ?? null,
        location: {
          lat: input.lat,
          lon: input.lon,
          label: locText,
        },
        reviewStatus: 'pending_review',
        createdByEmail: input.userEmail ?? null,
        dedupeKey: buildAlertDedupeKey({
          analysisType,
          type: 'flood',
          district: input.district ?? input.locationLabel,
          lat: input.lat,
          lon: input.lon,
          windowKey,
        }),
        createdAt: now,
        acknowledged: false,
      });
    }
  }

  if (isValidNormalizedScore(input.droughtScore)) {
    const droughtPercent = scoreToPercent(input.droughtScore);
    if (droughtPercent > thresholds.drought) {
      alerts.push({
        id: `alert_${randomUUID()}`,
        analysisId: input.analysisId ?? null,
        analysisType,
        type: 'drought',
        severity: droughtPercent >= 90 ? 'critical' : 'warning',
        score: droughtPercent,
        threshold: thresholds.drought,
        method: input.method,
        horizonDays: input.horizonDays ?? null,
        targetWindow: input.targetWindow ?? null,
        targetAt,
        dataFreshnessAsOf: input.dataFreshnessAsOf ?? null,
        district: input.district ?? null,
        message: `${originTag}: elevated drought indicator (${droughtPercent}/100, threshold ${thresholds.drought}/100) for ${locText}. ${disclaimer}`,
        sourceSummary: input.sourceSummary ?? null,
        contributingFactors: input.contributingFactors ?? null,
        limitations: input.limitations ?? null,
        location: {
          lat: input.lat,
          lon: input.lon,
          label: locText,
        },
        reviewStatus: 'pending_review',
        createdByEmail: input.userEmail ?? null,
        dedupeKey: buildAlertDedupeKey({
          analysisType,
          type: 'drought',
          district: input.district ?? input.locationLabel,
          lat: input.lat,
          lon: input.lon,
          windowKey,
        }),
        createdAt: now,
        acknowledged: false,
      });
    }
  }

  return alerts;
}
