import { readPowerAssessment, type CurrentAssessment } from '../data/current-assessment';
import { terrainContext, type TerrainContext } from '../data/terrain-context';
import {
  readNwpForecast,
  readGlofasRiverForecast,
  readSeasonalOutlook,
  type NwpForecastContext,
  type GlofasRiverContext,
  type SeasonalOutlookContext,
} from '../data/forecast-inputs';
import {
  predictFlood7d,
  predictDrought30d,
  type FloodPrediction7d,
  type DroughtPrediction30d,
} from '../data/predictive-workflows';
import { spectralContext, type SpectralContextResult } from './spectral-context';
import { districtContext, type DistrictContext } from './district-context';

export interface LocationPredictionDeps {
  district?: (lat: number, lon: number) => DistrictContext | null;
  power?: (lat: number, lon: number, now: Date) => Promise<CurrentAssessment>;
  nwp?: (lat: number, lon: number, now: Date) => Promise<NwpForecastContext | null>;
  glofas?: (lat: number, lon: number, now: Date) => Promise<GlofasRiverContext | null>;
  seasonal?: (lat: number, lon: number, now: Date) => Promise<SeasonalOutlookContext | null>;
  terrain?: (lat: number, lon: number) => Promise<TerrainContext | null>;
  spectral?: (lat: number, lon: number, now: Date) => Promise<SpectralContextResult>;
}

export interface LocationPrediction {
  analysisType: 'prediction';
  generatedAt: string;
  lat: number;
  lon: number;
  district: DistrictContext;
  flood: FloodPrediction7d;
  drought: DroughtPrediction30d;
}

/**
 * Generates distinct short-term (7-day flood) and medium-term (30-day drought)
 * experimental predictions for a validated Rwanda coordinate.
 *
 * Kept strictly distinct from `locationAssessment` (`analysisType: 'assessment'`).
 */
export async function locationPrediction(
  lat: number,
  lon: number,
  now = new Date(),
  deps: LocationPredictionDeps = {}
): Promise<LocationPrediction | null> {
  const resolveDistrict = deps.district ?? districtContext;
  const district = resolveDistrict(lat, lon);
  if (!district) return null;

  const resolvePower = deps.power ?? readPowerAssessment;
  const resolveNwp = deps.nwp ?? readNwpForecast;
  const resolveGlofas = deps.glofas ?? readGlofasRiverForecast;
  const resolveSeasonal = deps.seasonal ?? readSeasonalOutlook;
  const resolveTerrain = deps.terrain ?? terrainContext;
  const resolveSpectral = deps.spectral ?? spectralContext;

  const [assessment, nwp, glofas, seasonal, terrain, spectralOutcome] = await Promise.all([
    resolvePower(lat, lon, now),
    resolveNwp(lat, lon, now),
    resolveGlofas(lat, lon, now),
    resolveSeasonal(lat, lon, now),
    resolveTerrain(lat, lon),
    resolveSpectral(lat, lon, now),
  ]);

  const flood = predictFlood7d({
    assessment,
    nwp,
    glofas,
    terrain,
    spectral: spectralOutcome.observation,
    spectralStatus: spectralOutcome.status,
    now,
  });

  const drought = predictDrought30d({
    assessment,
    nwp,
    seasonal,
    spectral: spectralOutcome.observation,
    spectralStatus: spectralOutcome.status,
    now,
  });

  return {
    analysisType: 'prediction',
    generatedAt: now.toISOString(),
    lat,
    lon,
    district,
    flood,
    drought,
  };
}
