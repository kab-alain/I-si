/**
 * Current Assessment vs Experimental Future Risk Change Comparison.
 *
 * Keeps current provisional physical hazard screening (`analysisType: assessment`)
 * strictly distinct from experimental future predictions (`analysisType: prediction`),
 * while allowing analysts to inspect directional changes across each hazard's
 * own horizon (7-day flood vs 30-day drought).
 */

import type { LocationAssessment } from '@/lib/server/location-assessment';
import type { LocationPrediction } from '@/lib/server/location-prediction';

export type RiskChangeDirection = 'increasing' | 'decreasing' | 'stable' | 'unavailable';

export interface HazardChangeComparison {
  hazard: 'flood' | 'drought';
  currentLabel: string;
  currentWindow: string;
  currentMethod: string;
  currentScore: number | null;
  currentClassification: 'low' | 'moderate' | 'high' | 'unavailable';
  futureLabel: string;
  futureHorizonDays: number;
  futureTargetWindow: string;
  futureMethod: string;
  futureScore: number | null;
  futureClassification: 'low' | 'moderate' | 'high' | 'unavailable';
  /** Companion 60-day cumulative trajectory (drought only) */
  companionScore?: number | null;
  companionLabel?: string;
  companionWindow?: string;
  /** Signed difference (futureScore - currentScore) in [-1, 1], or null if either is unavailable */
  delta: number | null;
  /** Signed difference in percentage points (delta * 100), rounded to 1 decimal */
  deltaPoints: number | null;
  direction: RiskChangeDirection;
  interpretation: string;
}

export interface CurrentVsFutureComparison {
  districtName: string;
  analysisDate: string;
  predictionGeneratedAt: string | null;
  flood: HazardChangeComparison;
  drought: HazardChangeComparison;
  vulnerabilityContext: {
    district: string;
    exposure: number;
    vulnerability: number;
    year: 2018;
    source: string;
    note: string;
  };
  caveat: string;
}

const STABILITY_THRESHOLD = 0.05; // 5 points on 0–100 scale

function classifyAssessmentScore(score: number | null): 'low' | 'moderate' | 'high' | 'unavailable' {
  if (score === null || !Number.isFinite(score)) return 'unavailable';
  if (score >= 0.75) return 'high';
  if (score >= 0.4) return 'moderate';
  return 'low';
}

function computeDirection(delta: number | null): RiskChangeDirection {
  if (delta === null || !Number.isFinite(delta)) return 'unavailable';
  if (delta >= STABILITY_THRESHOLD) return 'increasing';
  if (delta <= -STABILITY_THRESHOLD) return 'decreasing';
  return 'stable';
}

function describeDelta(
  hazard: 'flood' | 'drought',
  direction: RiskChangeDirection,
  deltaPoints: number | null,
  horizonDays: number
): string {
  if (direction === 'unavailable' || deltaPoints === null) {
    return `Cannot compare current ${hazard} screening against the ${horizonDays}-day prediction because one or both inputs are unavailable.`;
  }
  const abs = Math.abs(deltaPoints).toFixed(1);
  if (direction === 'increasing') {
    return `Experimental ${horizonDays}-day ${hazard} screen is +${abs} pts higher than the current observed screen.`;
  }
  if (direction === 'decreasing') {
    return `Experimental ${horizonDays}-day ${hazard} screen is −${abs} pts lower than the current observed screen.`;
  }
  return `Experimental ${horizonDays}-day ${hazard} screen is within ±5 pts of the current observed screen (${deltaPoints >= 0 ? '+' : ''}${deltaPoints.toFixed(1)} pts).`;
}

export function buildCurrentVsFutureComparison(
  assessment: LocationAssessment,
  prediction: LocationPrediction | null | undefined
): CurrentVsFutureComparison {
  const observedWindow =
    assessment.from && assessment.asOf
      ? `${assessment.from} to ${assessment.asOf}`
      : 'Observations unavailable';

  const currentFlood = assessment.flood;
  const futureFlood = prediction?.flood.score ?? null;
  const floodDelta =
    currentFlood !== null && futureFlood !== null
      ? Number((futureFlood - currentFlood).toFixed(4))
      : null;
  const floodDeltaPoints =
    floodDelta !== null ? Number((floodDelta * 100).toFixed(1)) : null;
  const floodDirection = computeDirection(floodDelta);

  const currentDrought = assessment.drought;
  const futureDrought = prediction?.drought.score ?? null;
  const droughtDelta =
    currentDrought !== null && futureDrought !== null
      ? Number((futureDrought - currentDrought).toFixed(4))
      : null;
  const droughtDeltaPoints =
    droughtDelta !== null ? Number((droughtDelta * 100).toFixed(1)) : null;
  const droughtDirection = computeDirection(droughtDelta);

  return {
    districtName: assessment.district.name,
    analysisDate: assessment.generatedAt,
    predictionGeneratedAt: prediction?.generatedAt ?? null,
    flood: {
      hazard: 'flood',
      currentLabel: 'Current 7-day observed flood screen',
      currentWindow: observedWindow,
      currentMethod: assessment.method,
      currentScore: currentFlood,
      currentClassification: classifyAssessmentScore(currentFlood),
      futureLabel: 'Experimental 7-day flood prediction',
      futureHorizonDays: 7,
      futureTargetWindow: prediction
        ? `${prediction.flood.targetWindow.from} to ${prediction.flood.targetWindow.to}`
        : 'Unavailable',
      futureMethod: prediction?.flood.method ?? 'ISI-flood-predict-7d-v1',
      futureScore: futureFlood,
      futureClassification: prediction?.flood.classification ?? 'unavailable',
      delta: floodDelta,
      deltaPoints: floodDeltaPoints,
      direction: floodDirection,
      interpretation: describeDelta('flood', floodDirection, floodDeltaPoints, 7),
    },
    drought: {
      hazard: 'drought',
      currentLabel: 'Current 30-day observed drought screen',
      currentWindow: observedWindow,
      currentMethod: assessment.method,
      currentScore: currentDrought,
      currentClassification: classifyAssessmentScore(currentDrought),
      futureLabel: 'Experimental 30-day drought prediction',
      futureHorizonDays: 30,
      futureTargetWindow: prediction
        ? `${prediction.drought.targetWindow.from} to ${prediction.drought.targetWindow.to}`
        : 'Unavailable',
      futureMethod: prediction?.drought.method ?? 'ISI-drought-predict-30d-v1',
      futureScore: futureDrought,
      futureClassification: prediction?.drought.classification ?? 'unavailable',
      companionScore: prediction?.drought.cumulative60dScore ?? null,
      companionLabel: '60-day cumulative trajectory (30d observed + 30d forward)',
      companionWindow: prediction
        ? `${prediction.drought.cumulative60dWindow.from} to ${prediction.drought.cumulative60dWindow.to}`
        : undefined,
      delta: droughtDelta,
      deltaPoints: droughtDeltaPoints,
      direction: droughtDirection,
      interpretation: describeDelta('drought', droughtDirection, droughtDeltaPoints, 30),
    },
    vulnerabilityContext: {
      district: assessment.district.name,
      exposure: assessment.district.exposure,
      vulnerability: assessment.district.vulnerability,
      year: assessment.district.year,
      source: assessment.district.source,
      note: assessment.district.note,
    },
    caveat:
      'Current scores are provisional observed hazard screens (ISI-hazard-screen-v1); future scores are Ridge-calibrated experimental predictions with hazard-specific horizons (7-day flood, 30-day drought). Historical REMA 2018 district vulnerability is reported separately and never added into physical scores.',
  };
}
