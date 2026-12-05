/**
 * Phase 4 Predictive Environmental Risk Workflows (FR06, FR10).
 *
 * Implements two distinct, chronologically evaluated predictive workflows with hazard-appropriate horizons:
 *   1. Flood Prediction (`ISI-flood-predict-7d-v1`): Short-term 7-day forward horizon (Days +1 to +7).
 *   2. Drought Prediction (`ISI-drought-predict-30d-v1`): Medium-term 30-day forward horizon (Days +1 to +30)
 *      plus a companion 60-day cumulative drought trajectory ending at Day +30.
 *
 * Coefficients were calibrated via L2-regularized (Ridge) linear regression strictly on chronological
 * training windows (2024-03-15 to 2025-06-30 for flood; 2024-03-15 to 2025-05-31 for drought) across
 * 5 representative Rwanda districts (one per province), separated by leakage-prevention buffers (7d / 31d)
 * from held-out chronological test windows (2025-07 to 2026-11).
 *
 * No artificial confidence values, random perturbations, unsupported probabilities or arbitrary multipliers.
 */

import type { CurrentAssessment } from './current-assessment';
import type { TerrainContext } from './terrain-context';
import type { SpectralObservation, SpectralStatus } from '../server/spectral-context';
import type {
  NwpForecastContext,
  GlofasRiverContext,
  SeasonalOutlookContext,
} from './forecast-inputs';
import evaluationSummary from './prediction-evaluation-summary.json';

const DAY_MS = 86_400_000;
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'] as const;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

function addDaysIso(isoDate: string, days: number): string {
  return new Date(Date.parse(isoDate + 'T00:00:00Z') + days * DAY_MS).toISOString().slice(0, 10);
}

function monthCode(isoDate: string): (typeof MONTHS)[number] {
  return MONTHS[Number(isoDate.slice(5, 7)) - 1];
}

export type PredictiveClassification = 'low' | 'moderate' | 'high' | 'unavailable';
export type PredictiveStatus = 'experimental_evaluated' | 'unavailable';

export function classifyPredictiveScore(score: number | null): PredictiveClassification {
  if (score === null || !Number.isFinite(score)) return 'unavailable';
  if (score >= 0.65) return 'high';
  if (score >= 0.4) return 'moderate';
  return 'low';
}

// Transparent, reproducible Ridge-calibrated coefficients (fitted strictly on chronological training periods)
export const FLOOD_7D_COEFFICIENTS = {
  intercept: 0.002,
  forecastPeakDailyNorm: 0.057, // clamp01(F_peak / 50 mm/day)
  forecastTotal7dNorm: 0.414,   // clamp01(F_7d / 100 mm)
  antecedent7dNorm: 0.106,      // clamp01(A_7d / 100 mm)
  climatology7dNorm: 0.391,     // clamp01(Clim_7d / 100 mm)
} as const;

export const DROUGHT_30D_COEFFICIENTS = {
  future30d: {
    intercept: 0.292,
    antecedentDrought30: 0.053,
    nwpDeficit7d: 0.247,
    thermalStress: 0.034,       // clamp01(max(antTempAnom, nwpTempAnom) / 3 °C)
    targetClim30Norm: -0.243,   // targetClim30 / 150 mm
  },
  cumulative60dAtDay30: {
    intercept: 0.248,
    antecedentDrought30: 0.389,
    nwpDeficit7d: 0.115,
    thermalStress: 0.018,
    cumulClim60Norm: -0.129,    // cumulClim60 / 150 mm
  },
} as const;

export interface ContributingFactor {
  name: string;
  role: 'calibrated_predictor' | 'supplementary_context';
  value: string;
  source: string;
  effect: 'increases_hazard' | 'moderates_hazard' | 'contextual';
  contribution?: number;
}

export interface PredictionEvaluationSummary {
  calibrationPeriod: string;
  leakageBuffer: string;
  testPeriod: string;
  testSamples: number;
  groundTruth: string;
  metrics: {
    rmse: number;
    mae: number;
    pearsonR: number;
    skillScoreVsClimatology: number;
    skillScoreVsPersistence: number;
    triggerThreshold: number;
    precision: number;
    recall: number;
    f1: number;
    csi: number;
  };
  baselines: {
    climatologyRmse: number;
    persistenceRmse: number;
    climatologyF1: number;
    persistenceF1: number;
  };
}

// =========================================================================
// 1. FLOOD PREDICTION WORKFLOW (7-DAY SHORT-TERM HORIZON)
// =========================================================================

export interface FloodPrediction7dInput {
  assessment: CurrentAssessment;
  nwp: NwpForecastContext | null;
  glofas?: GlofasRiverContext | null;
  terrain?: TerrainContext | null;
  spectral?: SpectralObservation | null;
  spectralStatus?: SpectralStatus;
  now: Date;
}

export interface FloodPrediction7d {
  analysisType: 'prediction';
  hazard: 'flood';
  method: 'ISI-flood-predict-7d-v1';
  status: PredictiveStatus;
  // 1. Environmental outcome predicted
  outcome: string;
  // 2. Geographical area & supported spatial resolution
  spatialScope: {
    area: 'Rwanda (ADM2 district coverage)';
    targetResolution: string;
    inputResolutions: string[];
  };
  // 3. Input variables & data sources
  inputs: {
    forecast7dRainMm: number | null;
    forecastPeakDailyRainMm: number | null;
    antecedent7dRainMm: number | null;
    targetClimatology7dMm: number | null;
    sources: string[];
  };
  // 4. Historical reference periods
  referencePeriods: {
    climatology: '1991–2020 (NASA POWER MERRA-2 monthly normals)';
    modelCalibration: string;
  };
  // 5. Prediction generation time
  generatedAt: string;
  // 6. Future prediction target and horizon
  horizonDays: 7;
  horizonJustification: string;
  targetWindow: { from: string; to: string };
  // 7. Calculation / modeling methodology
  methodology: {
    type: string;
    equation: string;
    coefficients: typeof FLOOD_7D_COEFFICIENTS;
  };
  // 8. Output score or classification
  score: number | null;
  classification: PredictiveClassification;
  dailyForecast: Array<{ date: string; forecastRainMm: number; climatologyRainMm: number }>;
  // 9. Contributing environmental factors & supplementary context
  contributingFactors: ContributingFactor[];
  supplementaryContext: {
    riverDischarge: GlofasRiverContext | null;
    terrain: { elevationM: number; slopeDeg: number; dataset: string } | null;
    vegetation: { day: string; ndvi: number; ndmi: number; dataset: string } | null;
  };
  // 10. Evaluation methodology & limitations
  evaluation: PredictionEvaluationSummary;
  era5CrossCheckSummary: {
    rmse: number;
    pearsonR: number;
    skillScoreVsClimatology: number;
    skillScoreVsPersistence: number;
    f1: number;
  };
  missingInputs: string[];
  limitations: string[];
}

export function predictFlood7d(input: FloodPrediction7dInput): FloodPrediction7d {
  const { assessment, nwp, glofas = null, terrain = null, spectral = null, now } = input;
  const issuedDate = now.toISOString().slice(0, 10);
  const targetFrom = addDaysIso(issuedDate, 1);
  const targetTo = addDaysIso(issuedDate, 7);

  const missingInputs: string[] = [];
  const next7 = nwp && nwp.daily.length >= 7 ? nwp.daily.slice(0, 7) : null;
  if (!next7) {
    missingInputs.push('Complete 7-day NWP precipitation forecast (Open-Meteo Forecast API)');
  }
  if (assessment.isStale || assessment.rain7 === null) {
    missingInputs.push('Fresh antecedent 7-day rainfall observation (NASA POWER within 10-day lag)');
  }
  if (!assessment.climatologyMonthly) {
    missingInputs.push('1991–2020 monthly rainfall climatology (NASA POWER MERRA-2)');
  }

  let forecast7dRainMm: number | null = null;
  let forecastPeakDailyRainMm: number | null = null;
  let targetClimatology7dMm: number | null = null;
  const dailyForecast: Array<{ date: string; forecastRainMm: number; climatologyRainMm: number }> = [];

  if (next7) {
    forecast7dRainMm = Number(next7.reduce((s, d) => s + d.precipitationMm, 0).toFixed(1));
    forecastPeakDailyRainMm = Number(Math.max(...next7.map(d => d.precipitationMm)).toFixed(1));
  }

  if (assessment.climatologyMonthly) {
    let climSum = 0;
    for (let k = 1; k <= 7; k++) {
      const dt = addDaysIso(issuedDate, k);
      const cm = assessment.climatologyMonthly.rain[monthCode(dt)];
      climSum += cm;
      if (next7 && next7[k - 1]) {
        dailyForecast.push({
          date: dt,
          forecastRainMm: Number(next7[k - 1].precipitationMm.toFixed(1)),
          climatologyRainMm: Number(cm.toFixed(1)),
        });
      }
    }
    targetClimatology7dMm = Number(climSum.toFixed(1));
  }

  const antecedent7dRainMm = !assessment.isStale && assessment.rain7 !== null
    ? Number(assessment.rain7.toFixed(1))
    : null;

  let score: number | null = null;
  const contributingFactors: ContributingFactor[] = [];

  if (
    forecast7dRainMm !== null &&
    forecastPeakDailyRainMm !== null &&
    antecedent7dRainMm !== null &&
    targetClimatology7dMm !== null
  ) {
    const xPeak = clamp01(forecastPeakDailyRainMm / 50);
    const xSum = clamp01(forecast7dRainMm / 100);
    const xAnt = clamp01(antecedent7dRainMm / 100);
    const xClim = clamp01(targetClimatology7dMm / 100);

    const cPeak = FLOOD_7D_COEFFICIENTS.forecastPeakDailyNorm * xPeak;
    const cSum = FLOOD_7D_COEFFICIENTS.forecastTotal7dNorm * xSum;
    const cAnt = FLOOD_7D_COEFFICIENTS.antecedent7dNorm * xAnt;
    const cClim = FLOOD_7D_COEFFICIENTS.climatology7dNorm * xClim;

    score = Number(
      clamp01(FLOOD_7D_COEFFICIENTS.intercept + cPeak + cSum + cAnt + cClim).toFixed(4)
    );

    contributingFactors.push(
      {
        name: '7-day NWP cumulative rainfall forecast',
        role: 'calibrated_predictor',
        value: `${forecast7dRainMm.toFixed(1)} mm`,
        source: nwp!.provider,
        effect: forecast7dRainMm >= 50 ? 'increases_hazard' : 'moderates_hazard',
        contribution: Number(cSum.toFixed(3)),
      },
      {
        name: '7-day seasonal rainfall climatology (1991–2020)',
        role: 'calibrated_predictor',
        value: `${targetClimatology7dMm.toFixed(1)} mm`,
        source: 'NASA POWER MERRA-2 1991–2020 climatology',
        effect: targetClimatology7dMm >= 30 ? 'increases_hazard' : 'moderates_hazard',
        contribution: Number(cClim.toFixed(3)),
      },
      {
        name: 'Antecedent 7-day rainfall wetness',
        role: 'calibrated_predictor',
        value: `${antecedent7dRainMm.toFixed(1)} mm (through ${assessment.asOf})`,
        source: assessment.provider,
        effect: antecedent7dRainMm >= 40 ? 'increases_hazard' : 'moderates_hazard',
        contribution: Number(cAnt.toFixed(3)),
      },
      {
        name: 'Peak forecast daily rainfall intensity',
        role: 'calibrated_predictor',
        value: `${forecastPeakDailyRainMm.toFixed(1)} mm/day`,
        source: nwp!.provider,
        effect: forecastPeakDailyRainMm >= 25 ? 'increases_hazard' : 'moderates_hazard',
        contribution: Number(cPeak.toFixed(3)),
      }
    );
  }

  if (glofas) {
    contributingFactors.push({
      name: 'Copernicus GloFAS v4 river discharge outlook',
      role: 'supplementary_context',
      value: `7d peak ${glofas.forecast7dPeakDischargeM3s} m³/s (recent 7d mean ${glofas.past7dMeanDischargeM3s} m³/s${glofas.peakToRecentRatio !== null ? `, ratio ${glofas.peakToRecentRatio}×` : ''})`,
      source: glofas.provider,
      effect: glofas.peakToRecentRatio !== null && glofas.peakToRecentRatio >= 1.5 ? 'increases_hazard' : 'contextual',
    });
  }

  if (terrain) {
    contributingFactors.push({
      name: 'Local point slope & elevation (runoff context)',
      role: 'supplementary_context',
      value: `${Math.round(terrain.elevation)} m elevation, ${terrain.slope.toFixed(1)}° local slope`,
      source: `${terrain.provider} (${terrain.dataset})`,
      effect: 'contextual',
    });
  }

  if (spectral) {
    contributingFactors.push({
      name: 'Optical surface vegetation & wetness context',
      role: 'supplementary_context',
      value: `NDVI ${spectral.ndvi.toFixed(3)}, NDMI ${spectral.ndmi.toFixed(3)} (${spectral.day})`,
      source: `${spectral.provider} (${spectral.dataset})`,
      effect: 'contextual',
    });
  }

  const fEval = evaluationSummary.flood7dPowerTruth;
  const eEval = evaluationSummary.flood7dEra5Truth;

  return {
    analysisType: 'prediction',
    hazard: 'flood',
    method: 'ISI-flood-predict-7d-v1',
    status: score !== null ? 'experimental_evaluated' : 'unavailable',
    outcome:
      'Predicted forward 7-day rainfall-driven flood hazard screening score (0–1) matching ISI-hazard-screen-v1 on target window [Day +1 .. Day +7]',
    spatialScope: {
      area: 'Rwanda (ADM2 district coverage)',
      targetResolution: '0.5° × 0.625° NASA POWER verification scale (~11–25 km NWP input scale)',
      inputResolutions: [
        'Open-Meteo NWP Forecast: ~11–25 km operational grid',
        'NASA POWER antecedent & climatology: 0.5° × 0.625° (~55 × 69 km)',
        'Copernicus GloFAS v4 discharge (contextual): 0.05° (~5 km)',
        'Copernicus DEM GLO-90 terrain (contextual): ~90 m (~222 m gradient span)',
      ],
    },
    inputs: {
      forecast7dRainMm,
      forecastPeakDailyRainMm,
      antecedent7dRainMm,
      targetClimatology7dMm,
      sources: [
        'Open-Meteo Weather Forecast API (Days +1..+7)',
        'NASA POWER Daily PRECTOTCORR & 1991–2020 Climatology',
        ...(glofas ? ['Open-Meteo Flood API (Copernicus GloFAS v4)'] : []),
        ...(terrain ? ['Open-Meteo Elevation API (Copernicus DEM GLO-90)'] : []),
        ...(spectral ? ['Sentinel Hub Statistical API (Sentinel-2 L2A)'] : []),
      ],
    },
    referencePeriods: {
      climatology: '1991–2020 (NASA POWER MERRA-2 monthly normals)',
      modelCalibration: `${fEval.trainPeriod} (n=${fEval.trainSamples} station-days across 5 Rwanda provinces)`,
    },
    generatedAt: now.toISOString(),
    horizonDays: 7,
    horizonJustification:
      '7 days matches the synoptic-to-mesoscale window where operational NWP precipitation forecasts retain measurable skill over East Africa; convective QPF skill degrades rapidly beyond 7–10 days.',
    targetWindow: { from: targetFrom, to: targetTo },
    methodology: {
      type: 'L2-regularized (Ridge) linear regression calibrated on zero-leakage historical NWP lead-day 1..7 runs + antecedent POWER rainfall + 1991–2020 climatology',
      equation:
        'score = clamp01(0.002 + 0.057·clamp01(F_peak/50) + 0.414·clamp01(F_7d/100) + 0.106·clamp01(A_7d/100) + 0.391·clamp01(Clim_7d/100))',
      coefficients: FLOOD_7D_COEFFICIENTS,
    },
    score,
    classification: classifyPredictiveScore(score),
    dailyForecast,
    contributingFactors,
    supplementaryContext: {
      riverDischarge: glofas,
      terrain: terrain
        ? {
            elevationM: Math.round(terrain.elevation),
            slopeDeg: Number(terrain.slope.toFixed(1)),
            dataset: terrain.dataset,
          }
        : null,
      vegetation: spectral
        ? {
            day: spectral.day,
            ndvi: Number(spectral.ndvi.toFixed(3)),
            ndmi: Number(spectral.ndmi.toFixed(3)),
            dataset: spectral.dataset,
          }
        : null,
    },
    evaluation: {
      calibrationPeriod: fEval.trainPeriod,
      leakageBuffer: fEval.bufferGap,
      testPeriod: fEval.testPeriod,
      testSamples: fEval.testSamples,
      groundTruth: 'Observed NASA POWER daily PRECTOTCORR 7-day flood screen across 5 Rwanda provinces',
      metrics: {
        rmse: fEval.model.rmse,
        mae: fEval.model.mae,
        pearsonR: fEval.model.pearsonR,
        skillScoreVsClimatology: fEval.model.skillScoreVsClimatology,
        skillScoreVsPersistence: fEval.model.skillScoreVsPersistence,
        triggerThreshold: fEval.model.triggerThreshold,
        precision: fEval.model.precision,
        recall: fEval.model.recall,
        f1: fEval.model.f1,
        csi: fEval.model.csi,
      },
      baselines: {
        climatologyRmse: fEval.climatologyBaseline.rmse,
        persistenceRmse: fEval.persistenceBaseline.rmse,
        climatologyF1: fEval.climatologyBaseline.f1,
        persistenceF1: fEval.persistenceBaseline.f1,
      },
    },
    era5CrossCheckSummary: {
      rmse: eEval.model.rmse,
      pearsonR: eEval.model.pearsonR,
      skillScoreVsClimatology: eEval.model.skillScoreVsClimatology,
      skillScoreVsPersistence: eEval.model.skillScoreVsPersistence,
      f1: eEval.model.f1,
    },
    missingInputs,
    limitations: [
      'Experimental meteorological flood-trigger screen; does not simulate hydraulic flood depth, inundation extent, dam/culvert failure, or household losses.',
      'While continuous 7-day rainfall skill clearly beats climatology (+30.0% MSE skill vs POWER; +39.2% vs ERA5) and persistence (+40.8% / +54.1%), discrete exceedance detection at >=0.40 has modest F1 (0.285 vs POWER, 0.448 vs ERA5) because global NWP smooths localized convective storms.',
      'Not an official flood warning. Consult Meteo Rwanda and national disaster-management authorities for operational warnings.',
    ],
  };
}

// =========================================================================
// 2. DROUGHT PREDICTION WORKFLOW (30-DAY MEDIUM-TERM HORIZON)
// =========================================================================

export interface DroughtPrediction30dInput {
  assessment: CurrentAssessment;
  nwp: NwpForecastContext | null;
  seasonal?: SeasonalOutlookContext | null;
  spectral?: SpectralObservation | null;
  spectralStatus?: SpectralStatus;
  now: Date;
}

export interface DroughtPrediction30d {
  analysisType: 'prediction';
  hazard: 'drought';
  method: 'ISI-drought-predict-30d-v1';
  status: PredictiveStatus;
  // 1. Environmental outcome predicted
  outcome: string;
  // 2. Geographical area & supported spatial resolution
  spatialScope: {
    area: 'Rwanda (ADM2 district coverage)';
    targetResolution: string;
    inputResolutions: string[];
  };
  // 3. Input variables & data sources
  inputs: {
    antecedent30dDroughtScore: number | null;
    antecedent30dTempAnomalyC: number | null;
    nwp7dRainMm: number | null;
    nwp7dClimatologyRainMm: number | null;
    nwp7dRainDeficitFraction: number | null;
    nwp7dTempAnomalyC: number | null;
    target30dClimatologyRainMm: number | null;
    nwpDays8to15RainMm: number | null;
    nwpMeanEt0MmDay: number | null;
    surfaceSoilMoistureM3M3: number | null;
    sources: string[];
  };
  // 4. Historical reference periods
  referencePeriods: {
    climatology: '1991–2020 (NASA POWER MERRA-2 monthly normals)';
    modelCalibration: string;
  };
  // 5. Prediction generation time
  generatedAt: string;
  // 6. Future prediction target and horizon
  horizonDays: 30;
  horizonJustification: string;
  targetWindow: { from: string; to: string };
  cumulative60dWindow: { from: string; to: string };
  // 7. Calculation / modeling methodology
  methodology: {
    type: string;
    equationFuture30d: string;
    equationCumulative60d: string;
    coefficients: typeof DROUGHT_30D_COEFFICIENTS;
  };
  // 8. Output score or classification
  score: number | null; // Strictly future 30-day meteorological drought screen [t0+1 .. t0+30]
  classification: PredictiveClassification;
  cumulative60dScore: number | null; // Evaluated 60-day cumulative trajectory ending Day +30
  cumulative60dClassification: PredictiveClassification;
  // 9. Contributing environmental factors & supplementary context
  contributingFactors: ContributingFactor[];
  supplementaryContext: {
    days8to15NwpRainMm: number | null;
    meanEt0MmDay: number | null;
    surfaceSoilMoistureM3M3: number | null;
    seasonalEnsembleDays17to30: SeasonalOutlookContext | null;
    vegetation: { day: string; ndvi: number; ndmi: number; dataset: string } | null;
  };
  // 10. Evaluation methodology & limitations
  evaluation: PredictionEvaluationSummary;
  cumulative60dEvaluation: {
    rmse: number;
    mae: number;
    pearsonR: number;
    skillScoreVsClimatology: number;
    skillScoreVsPersistence: number;
    precision: number;
    recall: number;
    f1: number;
    csi: number;
  };
  missingInputs: string[];
  limitations: string[];
}

export function predictDrought30d(input: DroughtPrediction30dInput): DroughtPrediction30d {
  const { assessment, nwp, seasonal = null, spectral = null, now } = input;
  const issuedDate = now.toISOString().slice(0, 10);
  const targetFrom = addDaysIso(issuedDate, 1);
  const targetTo = addDaysIso(issuedDate, 30);
  const cumulFrom = addDaysIso(issuedDate, -29);

  const missingInputs: string[] = [];
  const next7 = nwp && nwp.daily.length >= 7 ? nwp.daily.slice(0, 7) : null;
  if (!next7) {
    missingInputs.push('Complete 7-day NWP precipitation & temperature forecast (Open-Meteo Forecast API)');
  }
  if (assessment.isStale || assessment.drought === null || assessment.anomaly === null) {
    missingInputs.push('Fresh, complete 30-day antecedent NASA POWER drought assessment (within 10-day lag)');
  }
  if (!assessment.climatologyMonthly) {
    missingInputs.push('1991–2020 monthly rainfall & temperature climatology (NASA POWER MERRA-2)');
  }

  let nwp7dRainMm: number | null = null;
  let nwp7dClimatologyRainMm: number | null = null;
  let nwp7dRainDeficitFraction: number | null = null;
  let nwp7dTempAnomalyC: number | null = null;
  let target30dClimatologyRainMm: number | null = null;
  let cumul60dClimatologyRainMm: number | null = null;

  const days8to15 = nwp && nwp.daily.length > 7 ? nwp.daily.slice(7, 15) : [];
  const nwpDays8to15RainMm =
    days8to15.length >= 7
      ? Number(days8to15.reduce((s, d) => s + d.precipitationMm, 0).toFixed(1))
      : null;

  const et0Values = (nwp?.daily ?? [])
    .map(d => d.et0Mm)
    .filter((v): v is number => v !== null);
  const nwpMeanEt0MmDay =
    et0Values.length >= 7
      ? Number((et0Values.reduce((a, b) => a + b, 0) / et0Values.length).toFixed(2))
      : null;

  if (assessment.climatologyMonthly) {
    let target30Clim = 0;
    for (let k = 1; k <= 30; k++) {
      target30Clim += assessment.climatologyMonthly.rain[monthCode(addDaysIso(issuedDate, k))];
    }
    target30dClimatologyRainMm = Number(target30Clim.toFixed(1));

    let cumul60Clim = 0;
    for (let k = -29; k <= 30; k++) {
      cumul60Clim += assessment.climatologyMonthly.rain[monthCode(addDaysIso(issuedDate, k))];
    }
    cumul60dClimatologyRainMm = Number(cumul60Clim.toFixed(1));

    if (next7) {
      let r7 = 0;
      let c7 = 0;
      let tAnomSum = 0;
      for (let k = 1; k <= 7; k++) {
        const dt = addDaysIso(issuedDate, k);
        const mc = monthCode(dt);
        r7 += next7[k - 1].precipitationMm;
        c7 += assessment.climatologyMonthly.rain[mc];
        tAnomSum += next7[k - 1].temperatureMeanC - assessment.climatologyMonthly.temperature[mc];
      }
      nwp7dRainMm = Number(r7.toFixed(1));
      nwp7dClimatologyRainMm = Number(c7.toFixed(1));
      nwp7dRainDeficitFraction = c7 > 0 ? Number(clamp01(1 - r7 / c7).toFixed(3)) : 0;
      nwp7dTempAnomalyC = Number((tAnomSum / 7).toFixed(2));
    }
  }

  const antecedent30dDroughtScore =
    !assessment.isStale && assessment.drought !== null ? Number(assessment.drought.toFixed(4)) : null;
  const antecedent30dTempAnomalyC =
    !assessment.isStale && assessment.anomaly !== null ? Number(assessment.anomaly.toFixed(2)) : null;

  let score: number | null = null;
  let cumulative60dScore: number | null = null;
  const contributingFactors: ContributingFactor[] = [];

  if (
    antecedent30dDroughtScore !== null &&
    antecedent30dTempAnomalyC !== null &&
    nwp7dRainDeficitFraction !== null &&
    nwp7dTempAnomalyC !== null &&
    target30dClimatologyRainMm !== null &&
    cumul60dClimatologyRainMm !== null
  ) {
    const thermalStress = clamp01(Math.max(antecedent30dTempAnomalyC, nwp7dTempAnomalyC) / 3);
    const wF = DROUGHT_30D_COEFFICIENTS.future30d;
    const wC = DROUGHT_30D_COEFFICIENTS.cumulative60dAtDay30;

    const cAnt = wF.antecedentDrought30 * antecedent30dDroughtScore;
    const cNwp = wF.nwpDeficit7d * nwp7dRainDeficitFraction;
    const cTherm = wF.thermalStress * thermalStress;
    const cClim = wF.targetClim30Norm * (target30dClimatologyRainMm / 150);

    score = Number(clamp01(wF.intercept + cAnt + cNwp + cTherm + cClim).toFixed(4));

    cumulative60dScore = Number(
      clamp01(
        wC.intercept +
          wC.antecedentDrought30 * antecedent30dDroughtScore +
          wC.nwpDeficit7d * nwp7dRainDeficitFraction +
          wC.thermalStress * thermalStress +
          wC.cumulClim60Norm * (cumul60dClimatologyRainMm / 150)
      ).toFixed(4)
    );

    contributingFactors.push(
      {
        name: 'Short-range 7-day NWP rainfall deficit vs 1991–2020 normal',
        role: 'calibrated_predictor',
        value: `${Math.round(nwp7dRainDeficitFraction * 100)}% shortfall (${nwp7dRainMm} mm forecast vs ${nwp7dClimatologyRainMm} mm normal)`,
        source: nwp!.provider,
        effect: nwp7dRainDeficitFraction >= 0.35 ? 'increases_hazard' : 'moderates_hazard',
        contribution: Number(cNwp.toFixed(3)),
      },
      {
        name: 'Seasonal rainfall regime (target 30-day 1991–2020 climatology)',
        role: 'calibrated_predictor',
        value: `${target30dClimatologyRainMm} mm expected over 30 days`,
        source: 'NASA POWER MERRA-2 1991–2020 climatology',
        effect: target30dClimatologyRainMm < 60 ? 'increases_hazard' : 'moderates_hazard',
        contribution: Number(cClim.toFixed(3)),
      },
      {
        name: 'Antecedent 30-day meteorological drought screen',
        role: 'calibrated_predictor',
        value: `${Math.round(antecedent30dDroughtScore * 100)} / 100 (through ${assessment.asOf})`,
        source: assessment.provider,
        effect: antecedent30dDroughtScore >= 0.4 ? 'increases_hazard' : 'moderates_hazard',
        contribution: Number(cAnt.toFixed(3)),
      },
      {
        name: 'Thermal anomaly stress (antecedent & 7-day NWP)',
        role: 'calibrated_predictor',
        value: `Antecedent ${antecedent30dTempAnomalyC >= 0 ? '+' : ''}${antecedent30dTempAnomalyC}°C; NWP 7d ${nwp7dTempAnomalyC >= 0 ? '+' : ''}${nwp7dTempAnomalyC}°C`,
        source: 'NASA POWER & Open-Meteo NWP',
        effect: thermalStress >= 0.3 ? 'increases_hazard' : 'moderates_hazard',
        contribution: Number(cTherm.toFixed(3)),
      }
    );
  }

  if (nwpDays8to15RainMm !== null || nwpMeanEt0MmDay !== null) {
    contributingFactors.push({
      name: 'Extended NWP Days +8..+15 rainfall & FAO ET0 context',
      role: 'supplementary_context',
      value: `${nwpDays8to15RainMm !== null ? `${nwpDays8to15RainMm} mm rain (Days +8..+15)` : 'Extended rain N/A'}${nwpMeanEt0MmDay !== null ? ` · Mean ET0 ${nwpMeanEt0MmDay} mm/day` : ''}${nwp?.surfaceSoilMoistureM3M3 != null ? ` · Modelled 0–1 cm soil moisture ${nwp.surfaceSoilMoistureM3M3} m³/m³` : ''}`,
      source: 'Open-Meteo 16-day NWP Forecast (uncalibrated beyond Day 7)',
      effect: 'contextual',
    });
  }

  if (seasonal) {
    contributingFactors.push({
      name: 'ECMWF SEAS5 sub-seasonal ensemble (Days +17..+30)',
      role: 'supplementary_context',
      value: `Rain median ${seasonal.rainSumMm.median} mm (IQR ${seasonal.rainSumMm.p25}–${seasonal.rainSumMm.p75} mm, ${seasonal.memberCount} members)`,
      source: seasonal.provider,
      effect: 'contextual',
    });
  }

  if (spectral) {
    contributingFactors.push({
      name: 'Sentinel-2 L2A canopy moisture & vegetation context',
      role: 'supplementary_context',
      value: `NDVI ${spectral.ndvi.toFixed(3)}, NDMI ${spectral.ndmi.toFixed(3)} (${spectral.day})`,
      source: `${spectral.provider} (${spectral.dataset})`,
      effect: spectral.ndvi < 0.35 || spectral.ndmi < 0 ? 'increases_hazard' : 'contextual',
    });
  }

  const dEval = evaluationSummary.drought30dFuturePowerTruth;
  const cEval = evaluationSummary.drought60dCumulativeAtDay30PowerTruth;

  return {
    analysisType: 'prediction',
    hazard: 'drought',
    method: 'ISI-drought-predict-30d-v1',
    status: score !== null ? 'experimental_evaluated' : 'unavailable',
    outcome:
      'Predicted strictly-future 30-day meteorological drought screening score (0–1) on [Day +1 .. Day +30], paired with the 60-day cumulative drought trajectory ending Day +30',
    spatialScope: {
      area: 'Rwanda (ADM2 district coverage)',
      targetResolution: '0.5° × 0.625° NASA POWER verification scale',
      inputResolutions: [
        'NASA POWER antecedent 30-day rain/temp & 1991–2020 climatology: 0.5° × 0.625° (~55 × 69 km)',
        'Open-Meteo NWP Forecast (Days +1..+7 calibrated; +8..+15 contextual): ~11–25 km',
        'Open-Meteo Seasonal ECMWF SEAS5 (Days +17..+30 contextual): ~0.4° (~36–40 km)',
        'Sentinel-2 L2A optical indices (contextual): 20 m grid over ~445 m box',
      ],
    },
    inputs: {
      antecedent30dDroughtScore,
      antecedent30dTempAnomalyC,
      nwp7dRainMm,
      nwp7dClimatologyRainMm,
      nwp7dRainDeficitFraction,
      nwp7dTempAnomalyC,
      target30dClimatologyRainMm,
      nwpDays8to15RainMm,
      nwpMeanEt0MmDay,
      surfaceSoilMoistureM3M3: nwp?.surfaceSoilMoistureM3M3 ?? null,
      sources: [
        'NASA POWER Daily PRECTOTCORR/T2M & 1991–2020 Climatology',
        'Open-Meteo Weather Forecast API (Days +1..+15)',
        ...(seasonal ? ['Open-Meteo Seasonal Forecast API (ECMWF SEAS5)'] : []),
        ...(spectral ? ['Sentinel Hub Statistical API (Sentinel-2 L2A)'] : []),
      ],
    },
    referencePeriods: {
      climatology: '1991–2020 (NASA POWER MERRA-2 monthly normals)',
      modelCalibration: `${dEval.trainPeriod} (n=${dEval.trainSamples} station-days across 5 Rwanda provinces)`,
    },
    generatedAt: now.toISOString(),
    horizonDays: 30,
    horizonJustification:
      'Meteorological drought develops cumulatively over multi-week to monthly timescales through rainfall shortfalls and evaporative demand; 30 days pairs short-range NWP forcing with seasonal climatology and antecedent moisture deficits.',
    targetWindow: { from: targetFrom, to: targetTo },
    cumulative60dWindow: { from: cumulFrom, to: targetTo },
    methodology: {
      type: 'L2-regularized (Ridge) linear regression calibrated on antecedent 30-day drought state, zero-leakage 7-day NWP rainfall deficit, thermal anomaly stress, and 1991–2020 target-window seasonal rainfall',
      equationFuture30d:
        'score_30d = clamp01(0.292 + 0.053·antD30 + 0.247·fDef7 + 0.034·thermalStress − 0.243·(Clim_30d/150))',
      equationCumulative60d:
        'score_60d = clamp01(0.248 + 0.389·antD30 + 0.115·fDef7 + 0.018·thermalStress − 0.129·(Clim_60d/150))',
      coefficients: DROUGHT_30D_COEFFICIENTS,
    },
    score,
    classification: classifyPredictiveScore(score),
    cumulative60dScore,
    cumulative60dClassification: classifyPredictiveScore(cumulative60dScore),
    contributingFactors,
    supplementaryContext: {
      days8to15NwpRainMm: nwpDays8to15RainMm,
      meanEt0MmDay: nwpMeanEt0MmDay,
      surfaceSoilMoistureM3M3: nwp?.surfaceSoilMoistureM3M3 ?? null,
      seasonalEnsembleDays17to30: seasonal,
      vegetation: spectral
        ? {
            day: spectral.day,
            ndvi: Number(spectral.ndvi.toFixed(3)),
            ndmi: Number(spectral.ndmi.toFixed(3)),
            dataset: spectral.dataset,
          }
        : null,
    },
    evaluation: {
      calibrationPeriod: dEval.trainPeriod,
      leakageBuffer: dEval.bufferGap,
      testPeriod: dEval.testPeriod,
      testSamples: dEval.testSamples,
      groundTruth: 'Observed NASA POWER strictly-future 30-day drought screen [Day +1..+30] across 5 Rwanda provinces',
      metrics: {
        rmse: dEval.model.rmse,
        mae: dEval.model.mae,
        pearsonR: dEval.model.pearsonR,
        skillScoreVsClimatology: dEval.model.skillScoreVsClimatology,
        skillScoreVsPersistence: dEval.model.skillScoreVsPersistence,
        triggerThreshold: dEval.model.triggerThreshold,
        precision: dEval.model.precision,
        recall: dEval.model.recall,
        f1: dEval.model.f1,
        csi: dEval.model.csi,
      },
      baselines: {
        climatologyRmse: dEval.climatologyBaseline.rmse,
        persistenceRmse: dEval.persistenceBaseline.rmse,
        climatologyF1: dEval.climatologyBaseline.f1,
        persistenceF1: dEval.persistenceBaseline.f1,
      },
    },
    cumulative60dEvaluation: {
      rmse: cEval.model.rmse,
      mae: cEval.model.mae,
      pearsonR: cEval.model.pearsonR,
      skillScoreVsClimatology: cEval.model.skillScoreVsClimatology,
      skillScoreVsPersistence: cEval.model.skillScoreVsPersistence,
      precision: cEval.model.precision,
      recall: cEval.model.recall,
      f1: cEval.model.f1,
      csi: cEval.model.csi,
    },
    missingInputs,
    limitations: [
      'Experimental sub-seasonal drought screen; tropical East African rainfall beyond Days 7–10 has limited deterministic predictability, reflected in modest strictly-future 30-day skill (+14.6% MSE skill vs climatology, r=0.393, F1=0.425).',
      'The 60-day cumulative trajectory has stronger skill (+53.6% vs climatology, +30.9% vs persistence, F1=0.703) partly because 30 antecedent days are already observed; always distinguish strictly-future 30-day skill from cumulative 60-day state.',
      'ECMWF SEAS5 ensemble values (Days +17..+30) and Sentinel-2 optical indices are presented as supplementary context because historical SEAS5 reforecasts and cloud-free Sentinel time series were not part of the 2024–2026 calibration archive.',
      'Does not replace official Meteo Rwanda seasonal outlooks or ICPAC/FEWS NET food-security assessments.',
    ],
  };
}
