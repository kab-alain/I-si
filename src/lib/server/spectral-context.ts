/**
 * Sentinel-2 L2A numerical spectral indices via Sentinel Hub Statistical API.
 *
 * Independent of the RGB imagery palette. Computes AOI means for NDVI, NDWI (McFeeters)
 * and NDMI on explicit surface reflectance inputs masked to Sentinel-2 Scene Classification
 * Layer (SCL) clear-sky classes: 4 (vegetation), 5 (bare/non-vegetated), 6 (water),
 * with non-negative reflectance and positive denominator guards.
 */

const AOI_HALF_DEG = 0.002;
const GRID_SIZE = 22;
const DAY_MS = 86_400_000;
const LOOKBACK_DAYS = 30;
const MIN_VALID_FRACTION = 0.5;

export const SPECTRAL_EVALSCRIPT = `//VERSION=3
function setup() {
  return {
    input: [{
      bands: ["B03", "B04", "B08", "B11", "SCL", "dataMask"],
      units: ["REFLECTANCE", "REFLECTANCE", "REFLECTANCE", "REFLECTANCE", "DN", "DN"]
    }],
    output: [
      { id: "indices", bands: 3, sampleType: "FLOAT32" },
      { id: "dataMask", bands: 1 }
    ]
  };
}
function evaluatePixel(s) {
  const nonNegative = s.B03 >= 0 && s.B04 >= 0 && s.B08 >= 0 && s.B11 >= 0;
  const a = s.B08 + s.B04;
  const b = s.B03 + s.B08;
  const c = s.B08 + s.B11;
  const valid = s.dataMask === 1 && [4, 5, 6].includes(s.SCL) && nonNegative && a > 0 && b > 0 && c > 0;
  return {
    indices: valid ? [(s.B08 - s.B04) / a, (s.B03 - s.B08) / b, (s.B08 - s.B11) / c] : [0, 0, 0],
    dataMask: [valid ? 1 : 0]
  };
}`;

export interface SpectralObservation {
  day: string;
  ndvi: number;
  ndwi: number;
  ndmi: number;
  validPixels: number;
  sampleCount: number;
  validFraction: number;
  provider: 'Sentinel Hub Statistical API';
  dataset: 'Sentinel-2 L2A';
  units: 'dimensionless reflectance ratio (-1 to +1)';
  spatialSupport: string;
  qualityMask: string;
  formulas: {
    ndvi: string;
    ndwi: string;
    ndmi: string;
  };
  limitations: string;
}

export type SpectralStatus =
  | 'available'
  | 'unconfigured'
  | 'no_valid_observation'
  | 'provider_error';

export interface SpectralContextResult {
  status: SpectralStatus;
  observation: SpectralObservation | null;
  reason: string;
  windowStart: string;
  windowEnd: string;
}

interface BandStats {
  mean?: unknown;
  sampleCount?: unknown;
  noDataCount?: unknown;
}

interface StatRow {
  interval?: { from?: unknown; to?: unknown };
  error?: unknown;
  outputs?: {
    indices?: {
      bands?: Record<string, { stats?: BandStats }>;
    };
  };
}

function validBandStats(stats: BandStats | undefined): stats is {
  mean: number;
  sampleCount: number;
  noDataCount: number;
} {
  if (!stats) return false;
  const { mean, sampleCount, noDataCount } = stats;
  return (
    typeof mean === 'number' &&
    Number.isFinite(mean) &&
    Math.abs(mean) <= 1 &&
    typeof sampleCount === 'number' &&
    Number.isInteger(sampleCount) &&
    sampleCount > 0 &&
    typeof noDataCount === 'number' &&
    Number.isInteger(noDataCount) &&
    noDataCount >= 0 &&
    noDataCount < sampleCount &&
    (sampleCount - noDataCount) / sampleCount >= MIN_VALID_FRACTION
  );
}

/**
 * Parse a Sentinel Hub Statistical API response for [start, endExclusive).
 * Returns the most recent daily interval whose B0 (NDVI), B1 (NDWI) and B2 (NDMI)
 * means are all finite in [-1, 1] with >= 50% clear-sky valid pixels.
 */
export function spectralResult(
  payload: unknown,
  start: string,
  endExclusive: string
): SpectralObservation | null {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
  const body = payload as { status?: unknown; data?: unknown };
  if (body.status !== undefined && body.status !== 'OK') return null;
  if (!Array.isArray(body.data)) return null;

  const rows = body.data as StatRow[];
  const results = rows.flatMap(row => {
    if (!row || row.error) return [];
    const from = typeof row.interval?.from === 'string' ? row.interval.from : '';
    const to = typeof row.interval?.to === 'string' ? row.interval.to : '';
    const day = from.slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !/^\d{4}-\d{2}-\d{2}/.test(to)) return [];
    if (day < start || day >= endExclusive) return [];

    const b0 = row.outputs?.indices?.bands?.B0?.stats;
    const b1 = row.outputs?.indices?.bands?.B1?.stats;
    const b2 = row.outputs?.indices?.bands?.B2?.stats;
    if (!validBandStats(b0) || !validBandStats(b1) || !validBandStats(b2)) return [];
    if (
      b0.sampleCount !== b1.sampleCount ||
      b0.sampleCount !== b2.sampleCount ||
      b0.noDataCount !== b1.noDataCount ||
      b0.noDataCount !== b2.noDataCount
    ) {
      return [];
    }

    const validPixels = b0.sampleCount - b0.noDataCount;
    return [
      {
        day,
        ndvi: b0.mean,
        ndwi: b1.mean,
        ndmi: b2.mean,
        validPixels,
        sampleCount: b0.sampleCount,
        validFraction: validPixels / b0.sampleCount,
        provider: 'Sentinel Hub Statistical API' as const,
        dataset: 'Sentinel-2 L2A' as const,
        units: 'dimensionless reflectance ratio (-1 to +1)' as const,
        spatialSupport: `${GRID_SIZE} × ${GRID_SIZE} grid (~20 m spacing) over ${(AOI_HALF_DEG * 2).toFixed(3)}° × ${(AOI_HALF_DEG * 2).toFixed(3)}° (~445 m) EPSG:4326 box`,
        qualityMask:
          'Sentinel-2 SCL classes 4 (vegetation), 5 (bare/non-vegetated), 6 (water); non-negative BOA reflectance; >=50% valid pixels required',
        formulas: {
          ndvi: '(B08 - B04) / (B08 + B04)',
          ndwi: '(B03 - B08) / (B03 + B08)',
          ndmi: '(B08 - B11) / (B08 + B11)',
        },
        limitations:
          'Optical observations are cloud-sensitive and represent the latest passing scene within 30 days, not continuous daily telemetry. Land-cover classes and direct soil-moisture observations are not derived here.',
      },
    ];
  });

  return results.sort((a, b) => b.day.localeCompare(a.day))[0] ?? null;
}

export async function spectralContext(
  lat: number,
  lon: number,
  now: Date,
  request: typeof fetch = fetch,
  credentials?: { clientId?: string; clientSecret?: string }
): Promise<SpectralContextResult> {
  const endDateMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const endExclusive = new Date(endDateMs + DAY_MS).toISOString().slice(0, 10);
  const start = new Date(endDateMs - (LOOKBACK_DAYS - 1) * DAY_MS).toISOString().slice(0, 10);
  const windowEnd = new Date(endDateMs).toISOString().slice(0, 10);

  const id = credentials ? credentials.clientId : process.env.SENTINEL_CLIENT_ID;
  const secret = credentials ? credentials.clientSecret : process.env.SENTINEL_CLIENT_SECRET;
  if (!id || !secret) {
    return {
      status: 'unconfigured',
      observation: null,
      reason: 'Sentinel Hub server credentials are not configured.',
      windowStart: start,
      windowEnd,
    };
  }

  try {
    const tokenResponse = await request('https://services.sentinel-hub.com/oauth/token', {
      method: 'POST',
      body: new URLSearchParams({
        grant_type: 'client_credentials',
        client_id: id,
        client_secret: secret,
      }),
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    });
    if (!tokenResponse.ok) {
      return {
        status: 'provider_error',
        observation: null,
        reason: `Sentinel Hub authentication failed (HTTP ${tokenResponse.status}).`,
        windowStart: start,
        windowEnd,
      };
    }

    const tokenBody = (await tokenResponse.json()) as { access_token?: unknown };
    const token = tokenBody?.access_token;
    if (typeof token !== 'string' || !token) {
      return {
        status: 'provider_error',
        observation: null,
        reason: 'Sentinel Hub returned an invalid access token payload.',
        windowStart: start,
        windowEnd,
      };
    }

    const response = await request('https://services.sentinel-hub.com/api/v1/statistics', {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(12000),
      cache: 'no-store',
      headers: {
        Authorization: 'Bearer ' + token,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        input: {
          bounds: {
            bbox: [lon - AOI_HALF_DEG, lat - AOI_HALF_DEG, lon + AOI_HALF_DEG, lat + AOI_HALF_DEG],
            properties: { crs: 'http://www.opengis.net/def/crs/EPSG/0/4326' },
          },
          data: [{ type: 'sentinel-2-l2a' }],
        },
        aggregation: {
          timeRange: { from: start + 'T00:00:00Z', to: endExclusive + 'T00:00:00Z' },
          aggregationInterval: { of: 'P1D' },
          width: GRID_SIZE,
          height: GRID_SIZE,
          evalscript: SPECTRAL_EVALSCRIPT,
        },
        calculations: { indices: {} },
      }),
    });

    if (!response.ok) {
      return {
        status: 'provider_error',
        observation: null,
        reason: `Sentinel Hub Statistical API failed (HTTP ${response.status}).`,
        windowStart: start,
        windowEnd,
      };
    }

    const payload = await response.json();
    if (!payload || typeof payload !== 'object' || !Array.isArray((payload as { data?: unknown }).data)) {
      return {
        status: 'provider_error',
        observation: null,
        reason: 'Sentinel Hub returned a malformed statistics payload.',
        windowStart: start,
        windowEnd,
      };
    }
    if ((payload as { status?: unknown }).status !== undefined && (payload as { status?: unknown }).status !== 'OK') {
      return {
        status: 'provider_error',
        observation: null,
        reason: 'Sentinel Hub returned a non-OK statistics status.',
        windowStart: start,
        windowEnd,
      };
    }

    const observation = spectralResult(payload, start, endExclusive);
    if (!observation) {
      return {
        status: 'no_valid_observation',
        observation: null,
        reason: `No Sentinel-2 L2A scene between ${start} and ${windowEnd} passed the >=50% clear-sky SCL [4,5,6] quality mask.`,
        windowStart: start,
        windowEnd,
      };
    }

    return {
      status: 'available',
      observation,
      reason: `Quality-screened Sentinel-2 L2A scene from ${observation.day}.`,
      windowStart: start,
      windowEnd,
    };
  } catch {
    return {
      status: 'provider_error',
      observation: null,
      reason: 'Sentinel Hub request timed out or failed.',
      windowStart: start,
      windowEnd,
    };
  }
}
