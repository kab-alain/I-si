/**
 * External Meteorological, Hydrological & Sub-Seasonal Forecast Input Adapters (Phase 4).
 *
 * All adapters validate coordinate proximity, date alignment, finite physical ranges and units,
 * returning null on missing, malformed, mislocated or timed-out responses.
 */

const DAY_MS = 86_400_000;

function addDaysIso(isoDate: string, days: number): string {
  return new Date(Date.parse(isoDate + 'T00:00:00Z') + days * DAY_MS).toISOString().slice(0, 10);
}

function finiteInRange(value: unknown, min: number, max: number): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
    ? value
    : null;
}

function quantile(sorted: number[], p: number): number {
  const pos = (sorted.length - 1) * p;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

// =========================================================================
// 1. OPEN-METEO 16-DAY NWP FORECAST (precipitation, temperature, ET0, 0-1cm soil moisture)
// =========================================================================

export interface NwpDailyPoint {
  date: string;
  precipitationMm: number;
  temperatureMeanC: number;
  et0Mm: number | null;
}

export interface NwpForecastContext {
  provider: 'Open-Meteo Weather Forecast API';
  resolution: '~11–25 km operational global NWP grid (snapped WGS84 cell)';
  snappedCoordinates: { lat: number; lon: number };
  issuedDate: string;
  daily: NwpDailyPoint[]; // 15 future days starting t0 + 1 (or up to 15 full forward days)
  surfaceSoilMoistureM3M3: number | null; // Current 24h mean modelled 0-1 cm soil moisture
}

export function parseNwpForecast(
  payload: unknown,
  lat: number,
  lon: number,
  now: Date
): NwpForecastContext | null {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
  const data = payload as {
    latitude?: unknown;
    longitude?: unknown;
    daily?: {
      time?: unknown;
      precipitation_sum?: unknown;
      temperature_2m_mean?: unknown;
      et0_fao_evapotranspiration?: unknown;
    };
    hourly?: {
      soil_moisture_0_to_1cm?: unknown;
    };
  };

  if (
    typeof data.latitude !== 'number' ||
    typeof data.longitude !== 'number' ||
    !Number.isFinite(data.latitude) ||
    !Number.isFinite(data.longitude) ||
    Math.abs(data.latitude - lat) > 0.35 ||
    Math.abs(data.longitude - lon) > 0.35
  ) {
    return null;
  }

  const times = data.daily?.time;
  const precips = data.daily?.precipitation_sum;
  const temps = data.daily?.temperature_2m_mean;
  const et0s = data.daily?.et0_fao_evapotranspiration;

  if (!Array.isArray(times) || !Array.isArray(precips) || !Array.isArray(temps)) return null;

  const issuedDate = now.toISOString().slice(0, 10);
  const firstTargetDate = addDaysIso(issuedDate, 1);

  const byDate = new Map<string, NwpDailyPoint>();
  for (let i = 0; i < times.length; i++) {
    const date = times[i];
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    const p = finiteInRange(precips[i], 0, 2000);
    const t = finiteInRange(temps[i], -60, 60);
    if (p === null || t === null) continue;
    const et0 = Array.isArray(et0s) ? finiteInRange(et0s[i], 0, 40) : null;
    byDate.set(date, { date, precipitationMm: p, temperatureMeanC: t, et0Mm: et0 });
  }

  // Require at least 7 consecutive forward days [t0+1 .. t0+7]
  const daily: NwpDailyPoint[] = [];
  for (let lead = 1; lead <= 15; lead++) {
    const targetDate = addDaysIso(issuedDate, lead);
    const row = byDate.get(targetDate);
    if (!row) {
      if (lead <= 7) return null;
      break;
    }
    daily.push(row);
  }
  if (daily.length < 7 || daily[0].date !== firstTargetDate) return null;

  let surfaceSoilMoistureM3M3: number | null = null;
  if (Array.isArray(data.hourly?.soil_moisture_0_to_1cm)) {
    const first24 = data.hourly.soil_moisture_0_to_1cm
      .slice(0, 24)
      .map(v => finiteInRange(v, 0, 1))
      .filter((v): v is number => v !== null);
    if (first24.length >= 12) {
      surfaceSoilMoistureM3M3 = Number(
        (first24.reduce((a, b) => a + b, 0) / first24.length).toFixed(3)
      );
    }
  }

  return {
    provider: 'Open-Meteo Weather Forecast API',
    resolution: '~11–25 km operational global NWP grid (snapped WGS84 cell)',
    snappedCoordinates: { lat: data.latitude, lon: data.longitude },
    issuedDate,
    daily,
    surfaceSoilMoistureM3M3,
  };
}

export async function readNwpForecast(
  lat: number,
  lon: number,
  now = new Date(),
  request: typeof fetch = fetch
): Promise<NwpForecastContext | null> {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const params = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    daily: 'precipitation_sum,temperature_2m_mean,et0_fao_evapotranspiration',
    hourly: 'soil_moisture_0_to_1cm',
    forecast_days: '16',
    timezone: 'UTC',
  });
  try {
    const res = await request('https://api.open-meteo.com/v1/forecast?' + params, {
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
      next: { revalidate: 1800 },
    });
    if (!res.ok) return null;
    return parseNwpForecast(await res.json(), lat, lon, now);
  } catch {
    return null;
  }
}

// =========================================================================
// 2. COPERNICUS GLOFAS v4 RIVER DISCHARGE FORECAST (Open-Meteo Flood API)
// =========================================================================

export interface GlofasRiverContext {
  provider: 'Open-Meteo Flood API (Copernicus GloFAS v4)';
  resolution: '0.05° (~5 km) hydrological river network grid';
  snappedCoordinates: { lat: number; lon: number };
  units: 'm³/s';
  past7dMeanDischargeM3s: number;
  forecast7dPeakDischargeM3s: number;
  forecast7dMeanDischargeM3s: number;
  peakToRecentRatio: number | null;
  limitations: string;
}

export function parseGlofasRiverForecast(
  payload: unknown,
  lat: number,
  lon: number,
  now: Date
): GlofasRiverContext | null {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
  const data = payload as {
    latitude?: unknown;
    longitude?: unknown;
    daily?: {
      time?: unknown;
      river_discharge?: unknown;
      river_discharge_mean?: unknown;
    };
  };

  if (
    typeof data.latitude !== 'number' ||
    typeof data.longitude !== 'number' ||
    !Number.isFinite(data.latitude) ||
    !Number.isFinite(data.longitude) ||
    Math.abs(data.latitude - lat) > 0.2 ||
    Math.abs(data.longitude - lon) > 0.2
  ) {
    return null;
  }

  const times = data.daily?.time;
  const values = data.daily?.river_discharge_mean ?? data.daily?.river_discharge;
  if (!Array.isArray(times) || !Array.isArray(values) || times.length !== values.length) return null;

  const issuedDate = now.toISOString().slice(0, 10);
  const past: number[] = [];
  const forward: number[] = [];

  for (let i = 0; i < times.length; i++) {
    const d = times[i];
    const v = finiteInRange(values[i], 0, 500_000);
    if (typeof d !== 'string' || v === null) continue;
    if (d <= issuedDate && d >= addDaysIso(issuedDate, -6)) past.push(v);
    else if (d >= addDaysIso(issuedDate, 1) && d <= addDaysIso(issuedDate, 7)) forward.push(v);
  }

  if (past.length < 5 || forward.length < 7) return null;
  const pastMean = past.reduce((a, b) => a + b, 0) / past.length;
  const fwdMean = forward.reduce((a, b) => a + b, 0) / forward.length;
  const fwdPeak = Math.max(...forward);

  return {
    provider: 'Open-Meteo Flood API (Copernicus GloFAS v4)',
    resolution: '0.05° (~5 km) hydrological river network grid',
    snappedCoordinates: { lat: data.latitude, lon: data.longitude },
    units: 'm³/s',
    past7dMeanDischargeM3s: Number(pastMean.toFixed(2)),
    forecast7dPeakDischargeM3s: Number(fwdPeak.toFixed(2)),
    forecast7dMeanDischargeM3s: Number(fwdMean.toFixed(2)),
    peakToRecentRatio: pastMean >= 0.1 ? Number((fwdPeak / pastMean).toFixed(2)) : null,
    limitations:
      'GloFAS v4 models gridded river channel discharge (~5 km cell); small headwater cells and urban pluvial drainage are not resolved at street or valley scale.',
  };
}

export async function readGlofasRiverForecast(
  lat: number,
  lon: number,
  now = new Date(),
  request: typeof fetch = fetch
): Promise<GlofasRiverContext | null> {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const params = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    daily: 'river_discharge,river_discharge_mean',
    past_days: '7',
    forecast_days: '8',
  });
  try {
    const res = await request('https://flood-api.open-meteo.com/v1/flood?' + params, {
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
      next: { revalidate: 3600 },
    });
    if (!res.ok) return null;
    return parseGlofasRiverForecast(await res.json(), lat, lon, now);
  } catch {
    return null;
  }
}

// =========================================================================
// 3. ECMWF SEAS5 SUB-SEASONAL ENSEMBLE OUTLOOK (Days +17 to +30 context)
// =========================================================================

export interface SeasonalOutlookContext {
  provider: 'Open-Meteo Seasonal Forecast API (ECMWF SEAS5)';
  resolution: '~0.4° (~36–40 km) global seasonal ensemble grid';
  window: { from: string; to: string };
  memberCount: number;
  rainSumMm: { p25: number; median: number; p75: number };
  meanTempC: { p25: number; median: number; p75: number } | null;
  limitations: string;
}

export function parseSeasonalOutlook(
  payload: unknown,
  lat: number,
  lon: number,
  now: Date
): SeasonalOutlookContext | null {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
  const data = payload as {
    latitude?: unknown;
    longitude?: unknown;
    daily?: Record<string, unknown>;
  };

  if (
    typeof data.latitude !== 'number' ||
    typeof data.longitude !== 'number' ||
    !Number.isFinite(data.latitude) ||
    !Number.isFinite(data.longitude) ||
    Math.abs(data.latitude - lat) > 0.6 ||
    Math.abs(data.longitude - lon) > 0.6
  ) {
    return null;
  }

  const daily = data.daily;
  if (!daily || !Array.isArray(daily.time)) return null;
  const times = daily.time as unknown[];

  const issuedDate = now.toISOString().slice(0, 10);
  const from = addDaysIso(issuedDate, 17);
  const to = addDaysIso(issuedDate, 30);

  const targetIndices: number[] = [];
  for (let i = 0; i < times.length; i++) {
    const d = times[i];
    if (typeof d === 'string' && d >= from && d <= to) targetIndices.push(i);
  }
  if (targetIndices.length < 14) return null;

  const rainKeys = Object.keys(daily).filter(
    k => k === 'precipitation_sum' || /^precipitation_sum_member\d+$/.test(k)
  );
  const tempKeys = Object.keys(daily).filter(
    k => k === 'temperature_2m_mean' || /^temperature_2m_mean_member\d+$/.test(k)
  );

  const memberRainSums: number[] = [];
  for (const key of rainKeys) {
    const arr = daily[key];
    if (!Array.isArray(arr)) continue;
    let sum = 0;
    let complete = true;
    for (const idx of targetIndices) {
      const v = finiteInRange(arr[idx], 0, 2000);
      if (v === null) {
        complete = false;
        break;
      }
      sum += v;
    }
    if (complete) memberRainSums.push(sum);
  }

  if (memberRainSums.length < 5) return null;
  memberRainSums.sort((a, b) => a - b);

  const memberTempMeans: number[] = [];
  for (const key of tempKeys) {
    const arr = daily[key];
    if (!Array.isArray(arr)) continue;
    let sum = 0;
    let complete = true;
    for (const idx of targetIndices) {
      const v = finiteInRange(arr[idx], -60, 60);
      if (v === null) {
        complete = false;
        break;
      }
      sum += v;
    }
    if (complete) memberTempMeans.push(sum / targetIndices.length);
  }
  memberTempMeans.sort((a, b) => a - b);

  return {
    provider: 'Open-Meteo Seasonal Forecast API (ECMWF SEAS5)',
    resolution: '~0.4° (~36–40 km) global seasonal ensemble grid',
    window: { from, to },
    memberCount: memberRainSums.length,
    rainSumMm: {
      p25: Number(quantile(memberRainSums, 0.25).toFixed(1)),
      median: Number(quantile(memberRainSums, 0.5).toFixed(1)),
      p75: Number(quantile(memberRainSums, 0.75).toFixed(1)),
    },
    meanTempC:
      memberTempMeans.length >= 5
        ? {
            p25: Number(quantile(memberTempMeans, 0.25).toFixed(1)),
            median: Number(quantile(memberTempMeans, 0.5).toFixed(1)),
            p75: Number(quantile(memberTempMeans, 0.75).toFixed(1)),
          }
        : null,
    limitations:
      'Supplementary sub-seasonal ensemble context for Days +17 to +30; not included in the 2024–2026 chronological backtest and shown separately from the calibrated drought score.',
  };
}

export async function readSeasonalOutlook(
  lat: number,
  lon: number,
  now = new Date(),
  request: typeof fetch = fetch
): Promise<SeasonalOutlookContext | null> {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const params = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    daily: 'precipitation_sum,temperature_2m_mean',
    forecast_days: '45',
    timezone: 'UTC',
  });
  try {
    const res = await request('https://seasonal-api.open-meteo.com/v1/seasonal?' + params, {
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
      next: { revalidate: 21600 },
    });
    if (!res.ok) return null;
    return parseSeasonalOutlook(await res.json(), lat, lon, now);
  } catch {
    return null;
  }
}
