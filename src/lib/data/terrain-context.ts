/**
 * Point elevation and local finite-difference terrain gradient via Open-Meteo Elevation API
 * (backed by Copernicus DEM GLO-90, ~90 m / 3 arc-second global grid).
 *
 * Uses a 5-point cross centred at (lat, lon) with ±0.001° (~111 m half-step, ~222 m span)
 * over WGS84. This is a point-centred DEM derivative, not a catchment or field terrain survey.
 */

const SAMPLE_STEP_DEG = 0.001;
const METRES_PER_DEG_LAT = 110574;
const METRES_PER_DEG_LON_EQ = 111320;

export interface TerrainContext {
  elevation: number;
  slope: number;
  aspect: number | null;
  units: {
    elevation: 'm';
    slope: 'degrees';
    aspect: 'degrees clockwise from north (null if flat)';
  };
  provider: 'Open-Meteo Elevation API';
  dataset: 'Copernicus DEM GLO-90';
  resolution: '~90 m (3 arc-second global DEM)';
  sampleSpacingDeg: number;
  sampleSpanM: { northSouth: number; eastWest: number };
  method: string;
  limitations: string;
}

export async function terrainContext(
  lat: number,
  lon: number,
  request: typeof fetch = fetch
): Promise<TerrainContext | null> {
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 85 || Math.abs(lon) > 180) {
    return null;
  }

  const step = SAMPLE_STEP_DEG;
  const params = new URLSearchParams({
    latitude: [lat, lat + step, lat - step, lat, lat].join(','),
    longitude: [lon, lon, lon, lon + step, lon - step].join(','),
  });

  try {
    const result = await request('https://api.open-meteo.com/v1/elevation?' + params, {
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
      next: { revalidate: 2592000 },
    });
    if (!result.ok) return null;

    const payload = (await result.json()) as { elevation?: unknown };
    const values = payload?.elevation;
    if (
      !Array.isArray(values) ||
      values.length !== 5 ||
      !values.every(v => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 5000)
    ) {
      return null;
    }

    const [elevation, north, south, east, west] = values as number[];
    const eastWestSpanM = 2 * step * METRES_PER_DEG_LON_EQ * Math.cos((lat * Math.PI) / 180);
    const northSouthSpanM = 2 * step * METRES_PER_DEG_LAT;
    const dx = (east - west) / eastWestSpanM;
    const dy = (north - south) / northSouthSpanM;

    const slope = (Math.atan(Math.hypot(dx, dy)) * 180) / Math.PI;
    const aspect =
      dx === 0 && dy === 0 ? null : ((Math.atan2(-dx, -dy) * 180) / Math.PI + 360) % 360;

    return {
      elevation,
      slope,
      aspect,
      units: {
        elevation: 'm',
        slope: 'degrees',
        aspect: 'degrees clockwise from north (null if flat)',
      },
      provider: 'Open-Meteo Elevation API',
      dataset: 'Copernicus DEM GLO-90',
      resolution: '~90 m (3 arc-second global DEM)',
      sampleSpacingDeg: step,
      sampleSpanM: {
        northSouth: Math.round(northSouthSpanM),
        eastWest: Math.round(eastWestSpanM),
      },
      method: `5-point centred finite-difference gradient (±${step}°, ~${Math.round(northSouthSpanM)} m N–S × ~${Math.round(eastWestSpanM)} m E–W over WGS84)`,
      limitations:
        'Point elevation and local ~222 m finite-difference derivative from a 90 m DEM; does not constitute a neighborhood or catchment-scale terrain survey.',
    };
  } catch {
    return null;
  }
}
