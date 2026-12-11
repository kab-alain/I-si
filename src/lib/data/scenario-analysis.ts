/**
 * Interactive Climate Scenario Analysis ("What-If" Simulator) Engine (Module 7).
 *
 * Allows Analysts and Policy Makers to perturb observed meteorological and forecast inputs
 * (rainfall anomaly %, temperature shift °C, extended dry-spell days, antecedent soil wetness %)
 * and compare Baseline vs. Simulated Flood & Drought risk scores, classification transitions,
 * alert-threshold crossings, and adaptation/policy recommendations.
 *
 * Uses the exact transparent ISI hazard screening equations (`ISI-hazard-screen-v1`) and
 * calibrated predictive coefficients (`ISI-flood-predict-7d-v1`, `ISI-drought-predict-30d-v1`)
 * with zero random perturbations.
 */

import {
  DROUGHT_30D_COEFFICIENTS,
  FLOOD_7D_COEFFICIENTS,
} from './predictive-workflows';

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const round3 = (v: number): number => Math.round(v * 1000) / 1000;

export interface ScenarioParameters {
  rainfallChangePct: number;     // -60 to +150 (%)
  tempShiftC: number;            // -1.0 to +4.0 (°C)
  drySpellExtraDays: number;     // 0 to 30 (days)
  antecedentWetnessPct: number;  // -50 to +100 (%)
}

export interface ScenarioPreset {
  id: string;
  label: string;
  description: string;
  params: ScenarioParameters;
}

export const SCENARIO_PRESETS: readonly ScenarioPreset[] = [
  {
    id: 'baseline',
    label: 'Baseline (Observed)',
    description: 'Unperturbed current observed conditions and forecast baseline.',
    params: {
      rainfallChangePct: 0,
      tempShiftC: 0,
      drySpellExtraDays: 0,
      antecedentWetnessPct: 0,
    },
  },
  {
    id: 'el_nino_wet',
    label: 'El Niño Heavy Rain (+60%)',
    description: 'Simulates an intense March–May or Oct–Dec wet anomaly on pre-saturated highland catchments.',
    params: {
      rainfallChangePct: 60,
      tempShiftC: 0.4,
      drySpellExtraDays: 0,
      antecedentWetnessPct: 45,
    },
  },
  {
    id: 'severe_drought',
    label: 'Severe Dry Season (-50% Rain)',
    description: 'Simulates failed seasonal rains with +2.0°C heat anomaly and 15 extra dry days.',
    params: {
      rainfallChangePct: -50,
      tempShiftC: 2.0,
      drySpellExtraDays: 15,
      antecedentWetnessPct: -35,
    },
  },
  {
    id: 'warming_2050',
    label: 'Warming Stress (+2.5°C & Extremes)',
    description: 'Simulates mid-century warming with amplified convective rainfall peaks (+35% rain, +2.5°C).',
    params: {
      rainfallChangePct: 35,
      tempShiftC: 2.5,
      drySpellExtraDays: 6,
      antecedentWetnessPct: 20,
    },
  },
];

export interface ScenarioBaselineInputs {
  district: string;
  province: string;
  peakDailyRainMm: number;       // 7-day peak daily rain (mm/day)
  rain7dMm: number;              // 7-day rainfall sum (mm)
  rain30dMm: number;             // 30-day rainfall sum (mm)
  normal30dMm: number;           // 1991–2020 30-day climatological normal (mm)
  tempAnomalyC: number;          // 30-day temperature anomaly (°C)
  forecastPeakDailyMm?: number;  // 7-day NWP forecast peak (mm/day)
  forecastTotal7dMm?: number;    // 7-day NWP forecast total (mm)
  floodAlertThreshold?: number;  // 0–100 (default 80)
  droughtAlertThreshold?: number;// 0–100 (default 75)
}

export type RiskBand = 'Low' | 'Moderate' | 'High';

function classifyBand(score: number): RiskBand {
  if (score >= 0.65) return 'High';
  if (score >= 0.4) return 'Moderate';
  return 'Low';
}

export interface ScenarioMetricComparison {
  label: string;
  baselineScore: number;         // 0..1
  scenarioScore: number;         // 0..1
  baselinePct: number;           // 0..100
  scenarioPct: number;           // 0..100
  deltaPoints: number;           // scenarioPct - baselinePct
  baselineBand: RiskBand;
  scenarioBand: RiskBand;
  crossesAlertThreshold: boolean;
  alertThresholdPct: number;
}

export interface ScenarioEvaluationResult {
  district: string;
  province: string;
  params: ScenarioParameters;
  perturbedInputs: {
    peakDailyRainMm: number;
    rain7dMm: number;
    rain30dMm: number;
    tempAnomalyC: number;
    forecastPeakDailyMm: number;
    forecastTotal7dMm: number;
  };
  currentFlood: ScenarioMetricComparison;
  currentDrought: ScenarioMetricComparison;
  predictedFlood7d: ScenarioMetricComparison;
  predictedDrought30d: ScenarioMetricComparison;
  policyRecommendations: string[];
}

export function evaluateClimateScenario(
  baseline: ScenarioBaselineInputs,
  rawParams: ScenarioParameters
): ScenarioEvaluationResult {
  const params: ScenarioParameters = {
    rainfallChangePct: Math.max(-60, Math.min(150, rawParams.rainfallChangePct)),
    tempShiftC: Math.max(-1, Math.min(4, rawParams.tempShiftC)),
    drySpellExtraDays: Math.max(0, Math.min(30, Math.round(rawParams.drySpellExtraDays))),
    antecedentWetnessPct: Math.max(-50, Math.min(100, rawParams.antecedentWetnessPct)),
  };

  const floodThreshold = baseline.floodAlertThreshold ?? 80;
  const droughtThreshold = baseline.droughtAlertThreshold ?? 75;

  const rainFactor = Math.max(0.05, 1 + params.rainfallChangePct / 100);
  const wetnessFactor = Math.max(0.2, 1 + params.antecedentWetnessPct / 100);
  const dryFraction = Math.max(0.1, (30 - params.drySpellExtraDays) / 30);

  const baseForecastPeak = baseline.forecastPeakDailyMm ?? baseline.peakDailyRainMm;
  const baseForecast7d = baseline.forecastTotal7dMm ?? baseline.rain7dMm;
  const clim7d = (baseline.normal30dMm / 30) * 7;

  // Baseline scores
  const baseCurFlood = round3(
    0.5 * clamp01(baseline.peakDailyRainMm / 50) + 0.5 * clamp01(baseline.rain7dMm / 100)
  );
  const baseDeficit30 =
    baseline.normal30dMm > 0
      ? clamp01((baseline.normal30dMm - baseline.rain30dMm) / baseline.normal30dMm)
      : 0;
  const baseCurDrought = round3(
    clamp01(0.7 * baseDeficit30 + 0.3 * clamp01(Math.max(0, baseline.tempAnomalyC) / 3))
  );

  const basePredFlood7d = round3(
    clamp01(
      FLOOD_7D_COEFFICIENTS.intercept +
        FLOOD_7D_COEFFICIENTS.forecastPeakDailyNorm * clamp01(baseForecastPeak / 50) +
        FLOOD_7D_COEFFICIENTS.forecastTotal7dNorm * clamp01(baseForecast7d / 100) +
        FLOOD_7D_COEFFICIENTS.antecedent7dNorm * clamp01(baseline.rain7dMm / 100) +
        FLOOD_7D_COEFFICIENTS.climatology7dNorm * clamp01(clim7d / 100)
    )
  );

  const baseNwpDeficit7 =
    clim7d > 0 ? clamp01((clim7d - baseForecast7d) / clim7d) : 0;
  const baseThermal = clamp01(Math.max(0, baseline.tempAnomalyC) / 3);
  const basePredDrought30d = round3(
    clamp01(
      DROUGHT_30D_COEFFICIENTS.future30d.intercept +
        DROUGHT_30D_COEFFICIENTS.future30d.antecedentDrought30 * baseCurDrought +
        DROUGHT_30D_COEFFICIENTS.future30d.nwpDeficit7d * baseNwpDeficit7 +
        DROUGHT_30D_COEFFICIENTS.future30d.thermalStress * baseThermal +
        DROUGHT_30D_COEFFICIENTS.future30d.targetClim30Norm * (baseline.normal30dMm / 150)
    )
  );

  // Perturbed inputs
  const scenPeak = Math.round(baseline.peakDailyRainMm * rainFactor * 10) / 10;
  const scenRain7d = Math.round(baseline.rain7dMm * wetnessFactor * rainFactor * 10) / 10;
  const scenRain30d = Math.round(baseline.rain30dMm * rainFactor * dryFraction * 10) / 10;
  const scenTempAnom = Math.round((baseline.tempAnomalyC + params.tempShiftC) * 10) / 10;
  const scenForecastPeak = Math.round(baseForecastPeak * rainFactor * 10) / 10;
  const scenForecast7d = Math.round(baseForecast7d * rainFactor * 10) / 10;

  // Scenario scores
  const scenCurFlood = round3(
    0.5 * clamp01(scenPeak / 50) + 0.5 * clamp01(scenRain7d / 100)
  );
  const scenDeficit30 =
    baseline.normal30dMm > 0
      ? clamp01((baseline.normal30dMm - scenRain30d) / baseline.normal30dMm)
      : 0;
  const drySpellBonus = clamp01(params.drySpellExtraDays / 30) * 0.2;
  const scenCurDrought = round3(
    clamp01(
      0.7 * scenDeficit30 +
        0.3 * clamp01(Math.max(0, scenTempAnom) / 3) +
        drySpellBonus
    )
  );

  const scenPredFlood7d = round3(
    clamp01(
      FLOOD_7D_COEFFICIENTS.intercept +
        FLOOD_7D_COEFFICIENTS.forecastPeakDailyNorm * clamp01(scenForecastPeak / 50) +
        FLOOD_7D_COEFFICIENTS.forecastTotal7dNorm * clamp01(scenForecast7d / 100) +
        FLOOD_7D_COEFFICIENTS.antecedent7dNorm * clamp01(scenRain7d / 100) +
        FLOOD_7D_COEFFICIENTS.climatology7dNorm * clamp01(clim7d / 100)
    )
  );

  const scenNwpDeficit7 =
    clim7d > 0 ? clamp01((clim7d - scenForecast7d) / clim7d) : 0;
  const scenThermal = clamp01(Math.max(0, scenTempAnom) / 3);
  const scenPredDrought30d = round3(
    clamp01(
      DROUGHT_30D_COEFFICIENTS.future30d.intercept +
        DROUGHT_30D_COEFFICIENTS.future30d.antecedentDrought30 * scenCurDrought +
        DROUGHT_30D_COEFFICIENTS.future30d.nwpDeficit7d * scenNwpDeficit7 +
        DROUGHT_30D_COEFFICIENTS.future30d.thermalStress * scenThermal +
        DROUGHT_30D_COEFFICIENTS.future30d.targetClim30Norm * (baseline.normal30dMm / 150) +
        drySpellBonus * 0.5
    )
  );

  const buildRow = (
    label: string,
    baseScore: number,
    scenScore: number,
    thresholdPct: number
  ): ScenarioMetricComparison => {
    const baselinePct = Math.round(baseScore * 100);
    const scenarioPct = Math.round(scenScore * 100);
    return {
      label,
      baselineScore: baseScore,
      scenarioScore: scenScore,
      baselinePct,
      scenarioPct,
      deltaPoints: scenarioPct - baselinePct,
      baselineBand: classifyBand(baseScore),
      scenarioBand: classifyBand(scenScore),
      crossesAlertThreshold: scenarioPct >= thresholdPct,
      alertThresholdPct: thresholdPct,
    };
  };

  const currentFlood = buildRow('Current Flood Screen', baseCurFlood, scenCurFlood, floodThreshold);
  const currentDrought = buildRow('Current Drought Screen', baseCurDrought, scenCurDrought, droughtThreshold);
  const predictedFlood7d = buildRow('7-Day Flood Prediction', basePredFlood7d, scenPredFlood7d, floodThreshold);
  const predictedDrought30d = buildRow('30-Day Drought Prediction', basePredDrought30d, scenPredDrought30d, droughtThreshold);

  const recommendations: string[] = [];
  if (predictedFlood7d.scenarioPct >= floodThreshold || currentFlood.scenarioPct >= floodThreshold) {
    recommendations.push(
      `Flood threshold (${floodThreshold}/100) exceeded in ${baseline.district}: prioritize stormwater drainage clearance, hillside terracing inspection, and pre-positioning emergency response assets with local authorities.`
    );
  } else if (predictedFlood7d.deltaPoints >= 15) {
    recommendations.push(
      `7-day flood risk rises by +${predictedFlood7d.deltaPoints} pts under this scenario: monitor river valley gauges and advise hillside communities to inspect runoff channels.`
    );
  }

  if (predictedDrought30d.scenarioPct >= droughtThreshold || currentDrought.scenarioPct >= droughtThreshold) {
    recommendations.push(
      `Drought threshold (${droughtThreshold}/100) exceeded in ${baseline.district}: activate water conservation guidance, prioritize drought-tolerant crop varieties, and schedule irrigation reserve audits.`
    );
  } else if (predictedDrought30d.deltaPoints >= 12) {
    recommendations.push(
      `30-day drought stress increases by +${predictedDrought30d.deltaPoints} pts: recommend mulching, rainwater harvesting retention, and staggered planting windows.`
    );
  }

  if (params.tempShiftC >= 2.0) {
    recommendations.push(
      `Thermal stress (+${params.tempShiftC.toFixed(1)}°C) elevates evapotranspiration demand: integrate heat-stress adaptation into district agricultural extension briefs.`
    );
  }

  if (recommendations.length === 0) {
    recommendations.push(
      `Simulated conditions in ${baseline.district} remain below configured alert thresholds (Flood ${floodThreshold}, Drought ${droughtThreshold}). Maintain routine REMA/Meteo Rwanda monitoring cadence.`
    );
  }

  return {
    district: baseline.district,
    province: baseline.province,
    params,
    perturbedInputs: {
      peakDailyRainMm: scenPeak,
      rain7dMm: scenRain7d,
      rain30dMm: scenRain30d,
      tempAnomalyC: scenTempAnom,
      forecastPeakDailyMm: scenForecastPeak,
      forecastTotal7dMm: scenForecast7d,
    },
    currentFlood,
    currentDrought,
    predictedFlood7d,
    predictedDrought30d,
    policyRecommendations: recommendations,
  };
}
