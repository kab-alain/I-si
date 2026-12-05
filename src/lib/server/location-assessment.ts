import { readPowerAssessment, type CurrentAssessment } from '../data/current-assessment';
import { terrainContext, type TerrainContext } from '../data/terrain-context';
import { spectralContext, type SpectralContextResult } from './spectral-context';
import { districtContext, type DistrictContext } from './district-context';

export interface LocationAssessmentDeps {
  power?: (lat: number, lon: number, now: Date) => Promise<CurrentAssessment>;
  terrain?: (lat: number, lon: number) => Promise<TerrainContext | null>;
  spectral?: (lat: number, lon: number, now: Date) => Promise<SpectralContextResult>;
  district?: (lat: number, lon: number) => DistrictContext | null;
}

export async function locationAssessment(
  lat: number,
  lon: number,
  now = new Date(),
  deps: LocationAssessmentDeps = {}
) {
  const resolveDistrict = deps.district ?? districtContext;
  const district = resolveDistrict(lat, lon);
  if (!district) return null;

  const resolvePower = deps.power ?? readPowerAssessment;
  const resolveTerrain = deps.terrain ?? terrainContext;
  const resolveSpectral = deps.spectral ?? spectralContext;

  const [climate, terrain, spectralOutcome] = await Promise.all([
    resolvePower(lat, lon, now),
    resolveTerrain(lat, lon),
    resolveSpectral(lat, lon, now),
  ]);

  return {
    ...climate,
    district,
    terrain,
    spectral: spectralOutcome.observation,
    spectralStatus: spectralOutcome.status,
    spectralReason: spectralOutcome.reason,
  };
}

export type LocationAssessment = NonNullable<Awaited<ReturnType<typeof locationAssessment>>>;
