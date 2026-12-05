/**
 * ISI current meteorological hazard screening (version 1, provisional).
 *
 * Uses NASA POWER daily meteorological estimates (MERRA-2 / GEOS-IT, Local Solar Time days,
 * native 0.5° latitude × 0.625° longitude grid) paired with NASA POWER 1991–2020 monthly
 * climatologies (MERRA-2, mm/day and °C) day-weighted across the 30-day observation window.
 *
 * Coordinates are WGS84. Thresholds and weights are provisional screening benchmarks,
 * not calibrated event probabilities or validated operational forecasts.
 */

const DAY = 86_400_000;
const LOOKBACK_DAYS = 40;
export const MAX_ASSESSMENT_LAG_DAYS = 10;

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'] as const;

export const PROVISIONAL_SCREEN_SPEC = {
  method: 'ISI-hazard-screen-v1',
  status: 'provisional_unvalidated' as const,
  flood: {
    formula: '0.5 * clamp(peakDailyRain / 50, 0, 1) + 0.5 * clamp(rain7d / 100, 0, 1)',
    peakDailyBenchmarkMm: 50,
    sevenDayBenchmarkMm: 100,
    weights: { peakDaily: 0.5, sevenDayTotal: 0.5 },
    requiredDays: 7,
  },
  drought: {
    formula: '0.8 * clamp(1 - rain30d / normal30d, 0, 1) + 0.2 * clamp(tempAnomaly30d / 3, 0, 1)',
    temperatureAnomalyBenchmarkC: 3,
    weights: { rainfallDeficit: 0.8, temperatureAnomaly: 0.2 },
    requiredDays: 30,
  },
  maxLagDays: MAX_ASSESSMENT_LAG_DAYS,
} as const;

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const dayKey = (ms: number) => new Date(ms).toISOString().slice(0, 10).replaceAll('-', '');
const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

function asObject(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function finiteInRange(value: unknown, min: number, max: number): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
    ? value
    : null;
}

interface PowerReader {
  valid: boolean;
  sources: string[];
  read: (name: 'T2M' | 'PRECTOTCORR', key: string) => number | null;
}

function powerReader(payload: unknown, lat: number, lon: number, climatology: boolean): PowerReader {
  const data = asObject(payload);
  const header = asObject(data.header);
  const point = asObject(data.geometry);
  const xy = point.coordinates;
  const fillValue = typeof header.fill_value === 'number' && Number.isFinite(header.fill_value)
    ? header.fill_value
    : null;
  // NASA POWER rounds returned point coordinates to 3 decimals (max rounding delta 0.0005°).
  const valid =
    point.type === 'Point' &&
    Array.isArray(xy) &&
    typeof xy[0] === 'number' &&
    typeof xy[1] === 'number' &&
    Number.isFinite(xy[0]) &&
    Number.isFinite(xy[1]) &&
    Math.abs(xy[0] - lon) <= 0.001 &&
    Math.abs(xy[1] - lat) <= 0.001 &&
    header.time_standard === 'LST' &&
    fillValue !== null &&
    (!climatology || /January 1991 - December 2020/i.test(String(header.range ?? '')));

  const sources = Array.isArray(header.sources)
    ? header.sources.filter((s): s is string => typeof s === 'string' && s.length > 0)
    : [];

  const fields = asObject(asObject(data.properties).parameter);
  const meta = asObject(data.parameters);

  const read = (name: 'T2M' | 'PRECTOTCORR', key: string): number | null => {
    const isTemperature = name === 'T2M';
    if (!valid || asObject(meta[name]).units !== (isTemperature ? 'C' : 'mm/day')) return null;
    const value = asObject(fields[name])[key];
    if (value === fillValue) return null;
    return finiteInRange(value, isTemperature ? -90 : 0, isTemperature ? 60 : 2000);
  };

  return { valid, sources, read };
}

export function currentAssessment(
  lat: number,
  lon: number,
  daily: unknown,
  climatology: unknown,
  now: Date
) {
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    lat < -2.9 ||
    lat > -1 ||
    lon < 28.7 ||
    lon > 31 ||
    !Number.isFinite(now.getTime())
  ) {
    throw new RangeError('Invalid assessment location or date');
  }

  const dailyReader = powerReader(daily, lat, lon, false);
  const normalReader = powerReader(climatology, lat, lon, true);
  const midnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());

  const rows = Array.from({ length: LOOKBACK_DAYS }, (_, i) => {
    const ms = midnight - (LOOKBACK_DAYS - i) * DAY;
    const date = new Date(ms).toISOString().slice(0, 10);
    const key = dayKey(ms);
    const month = MONTHS[new Date(ms).getUTCMonth()];
    return {
      date,
      rain: dailyReader.read('PRECTOTCORR', key),
      temperature: dailyReader.read('T2M', key),
      normalRain: normalReader.read('PRECTOTCORR', month),
      normalTemperature: normalReader.read('T2M', month),
    };
  });

  const latestAny = rows.map(row => row.rain !== null || row.temperature !== null).lastIndexOf(true);
  const latestPaired = rows.map(row => row.rain !== null && row.temperature !== null).lastIndexOf(true);

  // If one meteorological parameter lags the other by 1–2 days at the trailing edge,
  // anchor on the latest paired day so minor stream asymmetry does not discard a complete window.
  // Larger gaps remain anchored on latestAny so missing recent rainfall is never masked.
  const latest =
    latestPaired >= 29 && latestAny >= 0 && latestAny - latestPaired <= 2
      ? latestPaired
      : latestAny;

  const asOf = latest >= 0 ? rows[latest].date : null;
  const dataLagDays = asOf !== null ? Math.round((midnight - Date.parse(asOf + 'T00:00:00Z')) / DAY) : null;
  const isStale = dataLagDays === null || dataLagDays > MAX_ASSESSMENT_LAG_DAYS;

  const windowStart = latest >= 29 ? latest - 29 : 0;
  const window = latest >= 0 ? rows.slice(windowStart, latest + 1) : [];
  const hasFullWindow = window.length === 30;

  const rain = window.map(row => row.rain).filter((v): v is number => v !== null);
  const temperatures = window.map(row => row.temperature).filter((v): v is number => v !== null);
  const trailing7 = window.length >= 7 ? window.slice(-7) : [];
  const week = trailing7.map(row => row.rain).filter((v): v is number => v !== null);
  const normals = window.map(row => row.normalRain).filter((v): v is number => v !== null);
  const tempNormals = window.map(row => row.normalTemperature).filter((v): v is number => v !== null);

  const rain7 = week.length === 7 ? sum(week) : null;
  const peak = week.length === 7 ? Math.max(...week) : null;
  const rain30 = hasFullWindow && rain.length === 30 ? sum(rain) : null;
  const normal30 = hasFullWindow && normals.length === 30 ? sum(normals) : null;
  const anomaly =
    hasFullWindow && temperatures.length === 30 && tempNormals.length === 30
      ? mean(temperatures) - mean(tempNormals)
      : null;
  const deficit = rain30 !== null && normal30 !== null && normal30 > 0 ? 1 - rain30 / normal30 : null;

  // Stale observations must never produce current flood or drought screening scores.
  const flood =
    !isStale && peak !== null && rain7 !== null
      ? 0.5 * clamp01(peak / PROVISIONAL_SCREEN_SPEC.flood.peakDailyBenchmarkMm) +
        0.5 * clamp01(rain7 / PROVISIONAL_SCREEN_SPEC.flood.sevenDayBenchmarkMm)
      : null;
  const drought =
    !isStale && deficit !== null && anomaly !== null
      ? 0.8 * clamp01(deficit) +
        0.2 * clamp01(anomaly / PROVISIONAL_SCREEN_SPEC.drought.temperatureAnomalyBenchmarkC)
      : null;

  const missingInputs: string[] = [];
  if (!dailyReader.valid) {
    missingInputs.push('Valid NASA POWER daily meteorological payload (LST, mm/day, °C)');
  } else {
    if (dataLagDays === null) {
      missingInputs.push('Recent daily precipitation and temperature observations');
    } else if (isStale) {
      missingInputs.push(
        `Current observations within ${MAX_ASSESSMENT_LAG_DAYS} days (latest available day ${asOf} is ${dataLagDays} days old)`
      );
    }
    if (week.length < 7) {
      missingInputs.push(`7 consecutive daily precipitation observations (${week.length}/7 available)`);
    }
    if (!hasFullWindow || rain.length < 30) {
      missingInputs.push(`30 consecutive daily precipitation observations (${rain.length}/30 available)`);
    }
    if (!hasFullWindow || temperatures.length < 30) {
      missingInputs.push(`30 consecutive daily temperature observations (${temperatures.length}/30 available)`);
    }
  }

  if (!normalReader.valid) {
    missingInputs.push('Valid NASA POWER 1991–2020 monthly climatology payload');
  } else if (hasFullWindow && (normal30 === null || normal30 <= 0)) {
    missingInputs.push('Positive 1991–2020 seasonal precipitation reference');
  } else if (hasFullWindow && tempNormals.length < 30) {
    missingInputs.push('Complete 1991–2020 seasonal temperature reference');
  }

  const providerSources = dailyReader.sources.length > 0 ? dailyReader.sources : ['MERRA2', 'GEOSIT'];

  const climRainMonthly: Record<string, number> = {};
  const climTempMonthly: Record<string, number> = {};
  let climComplete = normalReader.valid;
  if (normalReader.valid) {
    for (const m of MONTHS) {
      const r = normalReader.read('PRECTOTCORR', m);
      const t = normalReader.read('T2M', m);
      if (r === null || t === null) {
        climComplete = false;
        break;
      }
      climRainMonthly[m] = r;
      climTempMonthly[m] = t;
    }
  }

  return {
    analysisType: 'assessment' as const,
    status: PROVISIONAL_SCREEN_SPEC.status,
    method: PROVISIONAL_SCREEN_SPEC.method,
    generatedAt: now.toISOString(),
    lat,
    lon,
    from: window[0]?.date ?? null,
    asOf,
    dataLagDays,
    isStale,
    maxLagDays: MAX_ASSESSMENT_LAG_DAYS,
    reference: '1991–2020',
    referenceMethod:
      'Day-weighted sum/mean of NASA POWER 1991–2020 monthly climatology (MERRA-2 mm/day and °C) across each calendar day in the 30-day window',
    provider: 'NASA POWER',
    providerSources,
    source: `NASA POWER daily (${providerSources.join('/')}) and 1991–2020 MERRA-2 climatology, Local Solar Time (LST) days`,
    resolution: '0.5° latitude × 0.625° longitude (~55 × 69 km native grid)',
    units: {
      dailyRainfall: 'mm/day',
      accumulatedRainfall: 'mm',
      temperature: '°C',
      screenScore: '0–1 provisional dimensionless screening index',
    },
    rain7,
    rain30,
    peak,
    normal30,
    temperature: window.at(-1)?.temperature ?? null,
    anomaly,
    deficit,
    flood,
    drought,
    rainDays: rain.length,
    temperatureDays: temperatures.length,
    weekRainDays: week.length,
    climatologyMonthly: climComplete ? { rain: climRainMonthly, temperature: climTempMonthly } : null,
    missingInputs,
    limitations: [
      'Coarse 0.5° × 0.625° (~55 × 69 km) reanalysis/assimilation grid; does not resolve local convective storms, micro-catchments, or floodplain hydraulics.',
      'Near-real-time NASA POWER daily records typically lag 2–5 days (GEOS-IT bridging MERRA-2). Scores are suppressed when latest data exceeds 10 days old or required days are missing.',
      'The 1991–2020 reference uses calendar-month daily means weighted across the 30-day window rather than exact day-of-year empirical distributions (e.g. fitted SPI-1).',
      'Flood and drought scores are provisional, unvalidated screening indices (0–1), not calibrated hazard probabilities, flood-extent maps, or official forecasts.',
    ],
    window,
  };
}

export type CurrentAssessment = ReturnType<typeof currentAssessment>;

export async function readPowerAssessment(
  lat: number,
  lon: number,
  now = new Date(),
  request: typeof fetch = fetch
) {
  const last = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - DAY;
  async function read(period: 'daily' | 'climatology', start: string, end: string) {
    const params = new URLSearchParams({
      parameters: 'PRECTOTCORR,T2M',
      community: 'AG',
      latitude: String(lat),
      longitude: String(lon),
      start,
      end,
      format: 'JSON',
    });
    try {
      const res = await request('https://power.larc.nasa.gov/api/temporal/' + period + '/point?' + params, {
        signal: AbortSignal.timeout(12000),
        redirect: 'error',
        next: { revalidate: period === 'daily' ? 3600 : 2592000 },
      });
      return res.ok ? await res.json() : null;
    } catch {
      return null;
    }
  }

  const [daily, normal] = await Promise.all([
    read('daily', dayKey(last - (LOOKBACK_DAYS - 1) * DAY), dayKey(last)),
    read('climatology', '1991', '2020'),
  ]);
  return currentAssessment(lat, lon, daily, normal, now);
}
