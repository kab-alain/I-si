/**
 * Flood Prediction Compatibility Wrapper (Phase 4).
 *
 * Delegates to the chronologically evaluated 7-day flood prediction workflow
 * (`ISI-flood-predict-7d-v1` in `predictive-workflows.ts`) using Open-Meteo 7-day NWP
 * precipitation forecasts, NASA POWER antecedent rainfall + 1991–2020 climatology, and
 * Open-Meteo Copernicus DEM GLO-90 point terrain.
 *
 * Artificial confidence formulas, OpenTopography placeholders, and arbitrary 0.9/0.8
 * horizon multipliers have been removed.
 */

import { readPowerAssessment } from './current-assessment';
import { readNwpForecast } from './forecast-inputs';
import { terrainContext } from './terrain-context';
import { predictFlood7d } from './predictive-workflows';

export interface FloodPredictionInput {
  latitude: number;
  longitude: number;
  predictionDays: number;
}

export interface FloodPredictionComponents {
  recentRainfall: {
    score: number;
    last7Days: number; // mm
    trend: 'increasing' | 'decreasing' | 'stable';
    intensity: number; // mm/day
  };
  historicalPatterns: {
    score: number;
    seasonalRisk: number;
    historicalFloods: number;
    longTermTrend: number;
  };
  terrainFactors: {
    score: number;
    elevation: number; // meters
    slope: number; // degrees
    drainageRisk: number;
  };
  vegetationCover: {
    score: number;
    ndvi: number;
    runoffPotential: number;
  };
}

export interface FloodPredictionResult {
  analysisType: 'prediction';
  method: 'ISI-flood-predict-7d-v1';
  predictionScore: number; // 0-1 scale (throws if required observations/forecasts unavailable)
  /** @deprecated Artificial confidence removed in Phase 4; inspect empirical evaluation metrics instead. */
  confidence: number;
  severity: 'low' | 'moderate' | 'high' | 'extreme';
  components: FloodPredictionComponents;
  recommendations: string[];
  predictedFloodRisk: {
    next24h: number;
    next3days: number;
    next7days: number;
  };
  timestamp: string;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export async function calculateFloodPrediction(
  input: FloodPredictionInput
): Promise<FloodPredictionResult> {
  const { latitude, longitude } = input;
  const now = new Date();

  const [assessment, nwp, terrain] = await Promise.all([
    readPowerAssessment(latitude, longitude, now),
    readNwpForecast(latitude, longitude, now),
    terrainContext(latitude, longitude),
  ]);

  const result = predictFlood7d({ assessment, nwp, terrain, now });
  if (result.score === null || !nwp || result.dailyForecast.length < 7) {
    throw new Error(
      `7-day flood prediction unavailable: ${result.missingInputs.join('; ') || 'missing required forecast or antecedent inputs'}`
    );
  }

  const day1Rain = result.dailyForecast[0].forecastRainMm;
  const days3Rain = result.dailyForecast.slice(0, 3).reduce((s, d) => s + d.forecastRainMm, 0);
  const days3Peak = Math.max(...result.dailyForecast.slice(0, 3).map(d => d.forecastRainMm));

  // Derive sub-window indicators directly from actual NWP rainfall (not arbitrary multipliers)
  const next24h = Number(clamp01(day1Rain / 50).toFixed(3));
  const next3days = Number((0.5 * clamp01(days3Peak / 50) + 0.5 * clamp01(days3Rain / 75)).toFixed(3));
  const next7days = result.score;

  const ant7d = result.inputs.antecedent7dRainMm ?? 0;
  const f7d = result.inputs.forecast7dRainMm ?? 0;
  const trend: 'increasing' | 'decreasing' | 'stable' =
    f7d > ant7d * 1.25 ? 'increasing' : f7d < ant7d * 0.75 ? 'decreasing' : 'stable';

  const severity: FloodPredictionResult['severity'] =
    result.score >= 0.65 ? 'high' : result.score >= 0.4 ? 'moderate' : 'low';

  const recommendations =
    severity === 'high'
      ? [
          'Experimental 7-day rainfall-driven flood screen is elevated; review drainage and catchment conditions locally.',
          'Consult official Meteo Rwanda weather bulletins and competent national authorities for warnings.',
        ]
      : severity === 'moderate'
        ? [
            'Monitor daily rainfall updates and check local drainage readiness over the next 7 days.',
            'Consult official Meteo Rwanda forecasts for updated guidance.',
          ]
        : ['Continue routine monitoring and check official Meteo Rwanda updates.'];

  return {
    analysisType: 'prediction',
    method: 'ISI-flood-predict-7d-v1',
    predictionScore: result.score,
    confidence: 0, // Artificial confidence removed in Phase 4
    severity,
    components: {
      recentRainfall: {
        score: clamp01(ant7d / 100),
        last7Days: ant7d,
        trend,
        intensity: Number((ant7d / 7).toFixed(2)),
      },
      historicalPatterns: {
        score: clamp01((result.inputs.targetClimatology7dMm ?? 0) / 100),
        seasonalRisk: clamp01((result.inputs.targetClimatology7dMm ?? 0) / 100),
        historicalFloods: 0,
        longTermTrend: 0,
      },
      terrainFactors: {
        score: 0, // Contextual only — not folded into calibrated meteorological score
        elevation: terrain ? Math.round(terrain.elevation) : 0,
        slope: terrain ? Number(terrain.slope.toFixed(2)) : 0,
        drainageRisk: 0,
      },
      vegetationCover: {
        score: 0,
        ndvi: 0,
        runoffPotential: 0,
      },
    },
    recommendations,
    predictedFloodRisk: {
      next24h,
      next3days,
      next7days,
    },
    timestamp: result.generatedAt,
  };
}
