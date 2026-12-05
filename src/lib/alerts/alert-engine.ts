/**
 * Early Warning Alert Engine
 * Evaluates flood/drought scores against configurable thresholds and records
 * whether each alert originated from a current assessment or a future prediction.
 */

import type {
  AlertEvaluationInput,
  AlertThresholds,
  RiskAlert,
} from '@/lib/types/alerts';
import { DEFAULT_ALERT_THRESHOLDS } from '@/lib/types/alerts';

function scoreToPercent(score: number): number {
  return score <= 1 ? Math.round(score * 100) : Math.round(score);
}

function generateAlertId(): string {
  return `alert_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

/**
 * Evaluate risk scores and generate alert objects when thresholds are exceeded.
 */
export function evaluateRiskAlerts(
  input: AlertEvaluationInput,
  thresholds: AlertThresholds = DEFAULT_ALERT_THRESHOLDS
): RiskAlert[] {
  const alerts: RiskAlert[] = [];
  const floodPercent = scoreToPercent(input.floodScore);
  const droughtPercent = scoreToPercent(input.droughtScore);
  const now = new Date().toISOString();
  const analysisType = input.analysisType ?? 'assessment';
  const originTag =
    analysisType === 'prediction'
      ? `Experimental future prediction${input.horizonDays ? ` (${input.horizonDays}d horizon)` : ''}`
      : 'Current hazard assessment';
  const locText = input.locationLabel ?? `${input.lat.toFixed(4)}, ${input.lon.toFixed(4)}`;

  if (floodPercent > thresholds.flood) {
    alerts.push({
      id: generateAlertId(),
      analysisType,
      type: 'flood',
      severity: floodPercent >= 90 ? 'critical' : 'warning',
      score: floodPercent,
      threshold: thresholds.flood,
      method: input.method,
      horizonDays: input.horizonDays ?? null,
      targetWindow: input.targetWindow ?? null,
      message: `${originTag}: elevated flood indicator (${floodPercent}/100) at ${locText}. Threshold: ${thresholds.flood}/100.`,
      location: {
        lat: input.lat,
        lon: input.lon,
        label: input.locationLabel,
      },
      createdAt: now,
      acknowledged: false,
    });
  }

  if (droughtPercent > thresholds.drought) {
    alerts.push({
      id: generateAlertId(),
      analysisType,
      type: 'drought',
      severity: droughtPercent >= 90 ? 'critical' : 'warning',
      score: droughtPercent,
      threshold: thresholds.drought,
      method: input.method,
      horizonDays: input.horizonDays ?? null,
      targetWindow: input.targetWindow ?? null,
      message: `${originTag}: elevated drought indicator (${droughtPercent}/100) at ${locText}. Threshold: ${thresholds.drought}/100.`,
      location: {
        lat: input.lat,
        lon: input.lon,
        label: input.locationLabel,
      },
      createdAt: now,
      acknowledged: false,
    });
  }

  return alerts;
}
