/**
 * Phase 3 Environmental Assessment — Reproducible Fixture Test Suite
 *
 * Run: node --test tests/phase3-environmental-assessment.mjs
 * Requires Node.js 22.15+ (uses native TypeScript stripping and module.registerHooks).
 * Makes ZERO real external network calls.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, resolve } from 'node:path';
import { registerHooks } from 'node:module';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// Resolve TypeScript extensionless relative imports and JSON imports in Node 22.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('@/')) {
      const target = resolve(repoRoot, 'src', specifier.slice(2));
      for (const candidate of [target + '.ts', target + '.tsx', resolve(target, 'index.ts')]) {
        if (existsSync(candidate)) {
          return nextResolve(pathToFileURL(candidate).href, context);
        }
      }
    }
    if ((specifier.startsWith('./') || specifier.startsWith('../')) && context.parentURL) {
      const parentDir = dirname(fileURLToPath(context.parentURL));
      const target = resolve(parentDir, specifier);
      if (specifier.endsWith('.json') && target.startsWith(resolve(repoRoot, 'data')) && existsSync(target)) {
        return {
          url: pathToFileURL(target).href,
          shortCircuit: true,
          importAttributes: { type: 'json' },
        };
      }
      for (const candidate of [target + '.ts', target + '.tsx', resolve(target, 'index.ts')]) {
        if (existsSync(candidate)) {
          return nextResolve(pathToFileURL(candidate).href, context);
        }
      }
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.endsWith('/data/rwanda-districts.json')) {
      const jsonText = readFileSync(fileURLToPath(url), 'utf8');
      return {
        format: 'module',
        shortCircuit: true,
        source: `export default ${jsonText};`,
      };
    }
    return nextLoad(url, context);
  },
});

const { currentAssessment, readPowerAssessment, MAX_ASSESSMENT_LAG_DAYS } = await import(
  '../src/lib/data/current-assessment.ts'
);
const { terrainContext } = await import('../src/lib/data/terrain-context.ts');
const { spectralResult, spectralContext } = await import('../src/lib/server/spectral-context.ts');
const { districtContext } = await import('../src/lib/server/district-context.ts');
const { locationAssessment } = await import('../src/lib/server/location-assessment.ts');
const { generateWeatherAlerts } = await import('../src/lib/api/extreme-weather.ts');
const { normalizeRiskLevel } = await import('../src/lib/recommendations/risk-recommendations.ts');
const { fetchSatelliteData } = await import('../src/lib/api/satellite-data.ts');
const { fetchClimateIndices } = await import('../src/lib/api/climate-indices.ts');
const { getAgricultureRecommendations } = await import('../src/lib/api/agriculture.ts');

const DAY = 86_400_000;
const NOW = new Date('2026-12-05T10:00:00Z');
const KIGALI = { lat: -1.9536, lon: 30.0606 };

function dayKey(ms) {
  return new Date(ms).toISOString().slice(0, 10).replaceAll('-', '');
}

function makePowerDaily({
  lat = KIGALI.lat,
  lon = KIGALI.lon,
  lagDays = 3,
  rainFn = () => 4.0,
  tempFn = () => 20.5,
  fillValue = -999.0,
  timeStandard = 'LST',
  rainUnits = 'mm/day',
  tempUnits = 'C',
  totalDays = 40,
} = {}) {
  const midnight = Date.UTC(NOW.getUTCFullYear(), NOW.getUTCMonth(), NOW.getUTCDate());
  const rain = {};
  const temp = {};
  for (let i = 0; i < totalDays; i++) {
    const ms = midnight - (totalDays - i) * DAY;
    const daysBeforeNow = totalDays - i;
    const key = dayKey(ms);
    if (daysBeforeNow < lagDays) {
      rain[key] = fillValue;
      temp[key] = fillValue;
    } else {
      rain[key] = rainFn(i, key, daysBeforeNow);
      temp[key] = tempFn(i, key, daysBeforeNow);
    }
  }
  return {
    type: 'Feature',
    // Simulate NASA POWER 3-decimal coordinate rounding
    geometry: { type: 'Point', coordinates: [Number(lon.toFixed(3)), Number(lat.toFixed(3)), 1550] },
    header: {
      sources: ['MERRA2', 'GEOSIT'],
      fill_value: fillValue,
      time_standard: timeStandard,
    },
    parameters: {
      PRECTOTCORR: { units: rainUnits },
      T2M: { units: tempUnits },
    },
    properties: {
      parameter: { PRECTOTCORR: rain, T2M: temp },
    },
  };
}

function makePowerClimatology({
  lat = KIGALI.lat,
  lon = KIGALI.lon,
  rainMonths = { JAN: 3, FEB: 3.2, MAR: 4.8, APR: 5.5, MAY: 4.2, JUN: 1.4, JUL: 0.8, AUG: 1.5, SEP: 2.4, OCT: 3.6, NOV: 4.5, DEC: 3.0 },
  tempMonths = { JAN: 20, FEB: 20.5, MAR: 20.2, APR: 19.8, MAY: 19.5, JUN: 19, JUL: 19.2, AUG: 20.1, SEP: 20.6, OCT: 20.3, NOV: 19.5, DEC: 19.8 },
  range = '30-year Meteorological and Solar Monthly & Annual Climatologies (January 1991 - December 2020)',
} = {}) {
  return {
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [Number(lon.toFixed(3)), Number(lat.toFixed(3)), 1550] },
    header: {
      sources: ['MERRA2'],
      fill_value: -999.0,
      time_standard: 'LST',
      range,
    },
    parameters: {
      PRECTOTCORR: { units: 'mm/day' },
      T2M: { units: 'C' },
    },
    properties: {
      parameter: { PRECTOTCORR: rainMonths, T2M: tempMonths },
    },
  };
}

function mockJsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

// =========================================================================
// 1. NASA POWER CURRENT ASSESSMENT FIXTURES
// =========================================================================

test('currentAssessment: ordinary complete 30-day window across Nov–Dec boundary with 3-day NRT lag', () => {
  const daily = makePowerDaily({ lagDays: 3, rainFn: () => 5.0, tempFn: () => 21.0 });
  const clim = makePowerClimatology();
  const res = currentAssessment(KIGALI.lat, KIGALI.lon, daily, clim, NOW);

  assert.equal(res.asOf, '2026-12-02');
  assert.equal(res.from, '2026-11-03');
  assert.equal(res.dataLagDays, 3);
  assert.equal(res.isStale, false);
  assert.equal(res.rainDays, 30);
  assert.equal(res.temperatureDays, 30);
  assert.equal(res.weekRainDays, 7);
  assert.equal(res.missingInputs.length, 0);

  // 7 days × 5 mm/day = 35 mm; peak = 5 mm/day
  assert.equal(res.rain7, 35);
  assert.equal(res.peak, 5);
  assert.ok(Math.abs(res.flood - (0.5 * (5 / 50) + 0.5 * (35 / 100))) < 1e-9);

  // 28 days in Nov (4.5 mm/day, 19.5°C) + 2 days in Dec (3.0 mm/day, 19.8°C)
  const expectedNormal30 = 28 * 4.5 + 2 * 3.0;
  const expectedTempNormal = (28 * 19.5 + 2 * 19.8) / 30;
  assert.ok(Math.abs(res.normal30 - expectedNormal30) < 1e-9);
  assert.equal(res.rain30, 150);
  assert.ok(Math.abs(res.anomaly - (21.0 - expectedTempNormal)) < 1e-9);
  // Rain exceeds normal (deficit < 0 -> clamped to 0), warming anomaly > 0
  const expectedDrought = 0.2 * ((21.0 - expectedTempNormal) / 3);
  assert.ok(Math.abs(res.drought - expectedDrought) < 1e-9);
});

test('currentAssessment: extreme heavy rainfall clamps flood screen to 1.0', () => {
  const daily = makePowerDaily({
    lagDays: 2,
    rainFn: (_i, _key, daysBeforeNow) => (daysBeforeNow <= 8 ? 60 : 5),
    tempFn: () => 19.0,
  });
  const res = currentAssessment(KIGALI.lat, KIGALI.lon, daily, makePowerClimatology(), NOW);
  assert.equal(res.flood, 1);
  assert.equal(res.drought, 0);
});

test('currentAssessment: extreme drought and heat clamps drought screen to 1.0', () => {
  const daily = makePowerDaily({ lagDays: 2, rainFn: () => 0, tempFn: () => 25.0 });
  const res = currentAssessment(KIGALI.lat, KIGALI.lon, daily, makePowerClimatology(), NOW);
  assert.equal(res.flood, 0);
  assert.equal(res.drought, 1);
  assert.equal(res.deficit, 1);
});

test('currentAssessment: internal gap inside trailing 7 days nullifies BOTH flood and drought screens', () => {
  const daily = makePowerDaily({
    lagDays: 3,
    rainFn: (_i, _key, daysBeforeNow) => (daysBeforeNow === 5 ? -999.0 : 4.0),
  });
  const res = currentAssessment(KIGALI.lat, KIGALI.lon, daily, makePowerClimatology(), NOW);
  assert.equal(res.weekRainDays, 6);
  assert.equal(res.rain7, null);
  assert.equal(res.peak, null);
  assert.equal(res.flood, null);
  assert.equal(res.rain30, null);
  assert.equal(res.drought, null);
  assert.ok(res.missingInputs.some(m => m.includes('7 consecutive')));
});

test('currentAssessment: internal gap outside trailing 7 days keeps flood screen valid while nullifying drought', () => {
  const daily = makePowerDaily({
    lagDays: 3,
    rainFn: (_i, _key, daysBeforeNow) => (daysBeforeNow === 20 ? -999.0 : 6.0),
  });
  const res = currentAssessment(KIGALI.lat, KIGALI.lon, daily, makePowerClimatology(), NOW);
  assert.equal(res.weekRainDays, 7);
  assert.notEqual(res.flood, null);
  assert.equal(res.rainDays, 29);
  assert.equal(res.rain30, null);
  assert.equal(res.drought, null);
});

test('currentAssessment: asymmetric 1-day trailing lag between T2M and PRECTOTCORR anchors on paired day', () => {
  const daily = makePowerDaily({
    lagDays: 2,
    rainFn: (_i, _key, daysBeforeNow) => (daysBeforeNow === 2 ? -999.0 : 4.0),
    tempFn: () => 20.0,
  });
  const res = currentAssessment(KIGALI.lat, KIGALI.lon, daily, makePowerClimatology(), NOW);
  assert.equal(res.asOf, '2026-12-02');
  assert.equal(res.rainDays, 30);
  assert.equal(res.temperatureDays, 30);
  assert.notEqual(res.flood, null);
  assert.notEqual(res.drought, null);
});

test('currentAssessment: stale data (>10 days old) withholds both flood and drought scores', () => {
  const daily = makePowerDaily({ lagDays: MAX_ASSESSMENT_LAG_DAYS + 5, rainFn: () => 2.0, tempFn: () => 20.0 });
  const res = currentAssessment(KIGALI.lat, KIGALI.lon, daily, makePowerClimatology(), NOW);
  assert.equal(res.isStale, true);
  assert.equal(res.dataLagDays, MAX_ASSESSMENT_LAG_DAYS + 5);
  assert.equal(res.flood, null);
  assert.equal(res.drought, null);
  assert.ok(res.missingInputs.some(m => m.includes('days old')));
});

test('currentAssessment: fill-values, out-of-range values, mislocated, wrong units/standard, malformed payloads all produce null scores', () => {
  const clim = makePowerClimatology();

  // All fill values
  const allFill = makePowerDaily({ lagDays: 99 });
  assert.equal(currentAssessment(KIGALI.lat, KIGALI.lon, allFill, clim, NOW).flood, null);
  assert.equal(currentAssessment(KIGALI.lat, KIGALI.lon, allFill, clim, NOW).drought, null);

  // Out-of-physical-range rain/temp
  const outOfRange = makePowerDaily({ lagDays: 3, rainFn: () => -5, tempFn: () => 95 });
  const outRes = currentAssessment(KIGALI.lat, KIGALI.lon, outOfRange, clim, NOW);
  assert.equal(outRes.flood, null);
  assert.equal(outRes.drought, null);

  // Mislocated response (0.05° shifted)
  const mislocated = makePowerDaily({ lat: KIGALI.lat + 0.05, lon: KIGALI.lon });
  const misRes = currentAssessment(KIGALI.lat, KIGALI.lon, mislocated, clim, NOW);
  assert.equal(misRes.flood, null);
  assert.equal(misRes.drought, null);

  // Wrong time standard (UTC instead of LST)
  const wrongStandard = makePowerDaily({ timeStandard: 'UTC' });
  assert.equal(currentAssessment(KIGALI.lat, KIGALI.lon, wrongStandard, clim, NOW).flood, null);

  // Wrong units
  const wrongUnits = makePowerDaily({ rainUnits: 'in/day' });
  assert.equal(currentAssessment(KIGALI.lat, KIGALI.lon, wrongUnits, clim, NOW).flood, null);

  // Wrong climatology range
  const wrongClim = makePowerClimatology({ range: '2000 - 2010' });
  const wrongClimRes = currentAssessment(KIGALI.lat, KIGALI.lon, makePowerDaily(), wrongClim, NOW);
  assert.notEqual(wrongClimRes.flood, null);
  assert.equal(wrongClimRes.drought, null);

  // Zero climatology reference
  const zeroClim = makePowerClimatology({
    rainMonths: { JAN: 0, FEB: 0, MAR: 0, APR: 0, MAY: 0, JUN: 0, JUL: 0, AUG: 0, SEP: 0, OCT: 0, NOV: 0, DEC: 0 },
  });
  const zeroClimRes = currentAssessment(KIGALI.lat, KIGALI.lon, makePowerDaily(), zeroClim, NOW);
  assert.equal(zeroClimRes.deficit, null);
  assert.equal(zeroClimRes.drought, null);

  // Malformed payloads
  for (const bad of [null, undefined, 'bad', 42, [], { broken: true }]) {
    const res = currentAssessment(KIGALI.lat, KIGALI.lon, bad, bad, NOW);
    assert.equal(res.flood, null);
    assert.equal(res.drought, null);
    assert.ok(res.missingInputs.length > 0);
  }

  // Invalid location / date throws RangeError
  assert.throws(() => currentAssessment(0.3, 32.5, allFill, clim, NOW), RangeError);
  assert.throws(() => currentAssessment(KIGALI.lat, KIGALI.lon, allFill, clim, new Date('invalid')), RangeError);
});

test('readPowerAssessment: provider HTTP 503 and timeout return null scores safely without throwing', async () => {
  const failingFetch = async () => mockJsonResponse({ error: 'unavailable' }, 503);
  const res503 = await readPowerAssessment(KIGALI.lat, KIGALI.lon, NOW, failingFetch);
  assert.equal(res503.flood, null);
  assert.equal(res503.drought, null);

  const timeoutFetch = async () => {
    const err = new Error('The operation was aborted due to timeout');
    err.name = 'TimeoutError';
    throw err;
  };
  const resTimeout = await readPowerAssessment(KIGALI.lat, KIGALI.lon, NOW, timeoutFetch);
  assert.equal(resTimeout.flood, null);
  assert.equal(resTimeout.drought, null);
});

// =========================================================================
// 2. TERRAIN CONTEXT (OPEN-METEO / COPERNICUS DEM GLO-90) FIXTURES
// =========================================================================

test('terrainContext: ordinary slope, flat terrain, cardinal aspect, malformed and error handling', async () => {
  // East-facing slope: west higher than east -> downslope aspect = 90° (East)
  const eastRes = await terrainContext(KIGALI.lat, KIGALI.lon, async () =>
    mockJsonResponse({ elevation: [1550, 1550, 1550, 1500, 1600] })
  );
  assert.ok(eastRes);
  assert.equal(eastRes.elevation, 1550);
  assert.ok(eastRes.slope > 20 && eastRes.slope < 30);
  assert.ok(Math.abs(eastRes.aspect - 90) < 0.01);
  assert.equal(eastRes.dataset, 'Copernicus DEM GLO-90');
  assert.equal(eastRes.units.elevation, 'm');

  // North-facing slope: south higher than north -> downslope aspect = 0° (North)
  const northRes = await terrainContext(KIGALI.lat, KIGALI.lon, async () =>
    mockJsonResponse({ elevation: [1550, 1500, 1600, 1550, 1550] })
  );
  assert.ok(northRes && Math.abs(northRes.aspect - 0) < 0.01);

  // Flat terrain -> slope 0, aspect null
  const flatRes = await terrainContext(KIGALI.lat, KIGALI.lon, async () =>
    mockJsonResponse({ elevation: [1500, 1500, 1500, 1500, 1500] })
  );
  assert.ok(flatRes);
  assert.equal(flatRes.slope, 0);
  assert.equal(flatRes.aspect, null);

  // Wrong array length / out-of-range / HTTP 500 / timeout
  assert.equal(
    await terrainContext(KIGALI.lat, KIGALI.lon, async () => mockJsonResponse({ elevation: [1500, 1500] })),
    null
  );
  assert.equal(
    await terrainContext(KIGALI.lat, KIGALI.lon, async () => mockJsonResponse({ elevation: [1500, -999, 1500, 1500, 1500] })),
    null
  );
  assert.equal(
    await terrainContext(KIGALI.lat, KIGALI.lon, async () => mockJsonResponse({}, 500)),
    null
  );
  assert.equal(
    await terrainContext(KIGALI.lat, KIGALI.lon, async () => { throw new Error('timeout'); }),
    null
  );
});

// =========================================================================
// 3. SENTINEL HUB STATISTICAL API FIXTURES
// =========================================================================

test('spectralResult & spectralContext: ordinary, cloudy, malformed, unconfigured and error fixtures', async () => {
  const validPayload = {
    status: 'OK',
    data: [
      {
        interval: { from: '2026-11-20T00:00:00Z', to: '2026-11-21T00:00:00Z' },
        outputs: {
          indices: {
            bands: {
              B0: { stats: { mean: 0.42, sampleCount: 484, noDataCount: 100 } },
              B1: { stats: { mean: -0.35, sampleCount: 484, noDataCount: 100 } },
              B2: { stats: { mean: 0.18, sampleCount: 484, noDataCount: 100 } },
            },
          },
        },
      },
      // More recent but >50% cloud masked -> must be skipped
      {
        interval: { from: '2026-12-03T00:00:00Z', to: '2026-12-04T00:00:00Z' },
        outputs: {
          indices: {
            bands: {
              B0: { stats: { mean: 0.9, sampleCount: 484, noDataCount: 300 } },
              B1: { stats: { mean: -0.1, sampleCount: 484, noDataCount: 300 } },
              B2: { stats: { mean: 0.2, sampleCount: 484, noDataCount: 300 } },
            },
          },
        },
      },
      // Latest valid clear-sky scene -> must be selected
      {
        interval: { from: '2026-12-01T00:00:00Z', to: '2026-12-02T00:00:00Z' },
        outputs: {
          indices: {
            bands: {
              B0: { stats: { mean: 0.61, sampleCount: 484, noDataCount: 40 } },
              B1: { stats: { mean: -0.52, sampleCount: 484, noDataCount: 40 } },
              B2: { stats: { mean: 0.27, sampleCount: 484, noDataCount: 40 } },
            },
          },
        },
      },
    ],
  };

  let capturedStatsBody = null;
  const okFetch = async (url, init) => {
    if (String(url).includes('/oauth/token')) {
      return mockJsonResponse({ access_token: 'fixture-token' });
    }
    capturedStatsBody = JSON.parse(init.body);
    return mockJsonResponse(validPayload);
  };

  const res = await spectralContext(KIGALI.lat, KIGALI.lon, NOW, okFetch, {
    clientId: 'id',
    clientSecret: 'secret',
  });
  assert.equal(res.status, 'available');
  assert.ok(res.observation);
  assert.equal(res.observation.day, '2026-12-01');
  assert.equal(res.observation.ndvi, 0.61);
  assert.equal(res.observation.validPixels, 444);
  assert.equal(capturedStatsBody.input.bounds.properties.crs, 'http://www.opengis.net/def/crs/EPSG/0/4326');
  assert.equal(capturedStatsBody.aggregation.width, 22);
  assert.equal(capturedStatsBody.aggregation.timeRange.to, '2026-12-06T00:00:00Z');
  assert.ok(capturedStatsBody.aggregation.evalscript.includes('REFLECTANCE'));

  // Missing credentials -> unconfigured with zero network calls
  let fetchCalled = false;
  const unconfigured = await spectralContext(
    KIGALI.lat,
    KIGALI.lon,
    NOW,
    async () => {
      fetchCalled = true;
      return mockJsonResponse({});
    },
    { clientId: '', clientSecret: '' }
  );
  assert.equal(unconfigured.status, 'unconfigured');
  assert.equal(unconfigured.observation, null);
  assert.equal(fetchCalled, false);

  // All cloudy / string NaN / out-of-range mean -> no_valid_observation
  const cloudyPayload = {
    status: 'OK',
    data: [
      {
        interval: { from: '2026-12-01T00:00:00Z', to: '2026-12-02T00:00:00Z' },
        outputs: {
          indices: {
            bands: {
              B0: { stats: { mean: 'NaN', sampleCount: 484, noDataCount: 484 } },
              B1: { stats: { mean: 'NaN', sampleCount: 484, noDataCount: 484 } },
              B2: { stats: { mean: 'NaN', sampleCount: 484, noDataCount: 484 } },
            },
          },
        },
      },
    ],
  };
  assert.equal(spectralResult(cloudyPayload, '2026-11-06', '2026-12-06'), null);

  // OAuth failure -> provider_error
  const authFail = await spectralContext(
    KIGALI.lat,
    KIGALI.lon,
    NOW,
    async () => mockJsonResponse({ error: 'unauthorized' }, 401),
    { clientId: 'id', clientSecret: 'bad' }
  );
  assert.equal(authFail.status, 'provider_error');
  assert.equal(authFail.observation, null);

  // Timeout -> provider_error
  const timeoutRes = await spectralContext(
    KIGALI.lat,
    KIGALI.lon,
    NOW,
    async () => { throw new Error('TimeoutError'); },
    { clientId: 'id', clientSecret: 'secret' }
  );
  assert.equal(timeoutRes.status, 'provider_error');
});

// =========================================================================
// 4. RWANDA ADM2 DISTRICT POLYGONS & REMA 2018 ARTIFACT INTEGRITY
// =========================================================================

test('districtContext & data/rwanda-districts.json: 30 valid polygons, attribution, REMA 2018 ranges, lookups', () => {
  const geojson = JSON.parse(readFileSync(resolve(repoRoot, 'data/rwanda-districts.json'), 'utf8'));
  assert.equal(geojson.type, 'FeatureCollection');
  assert.equal(geojson.features.length, 30);
  assert.match(geojson.attribution, /Open Data Rwanda/i);
  assert.match(geojson.attribution, /geoBoundaries/i);
  assert.match(geojson.attribution, /2012/);
  assert.match(geojson.attribution, /CC BY 4\.0/i);
  assert.match(geojson.attribution, /REMA 2018 Table 3\.12/i);

  const names = new Set();
  for (const feature of geojson.features) {
    const name = feature.properties.shapeName;
    assert.ok(typeof name === 'string' && name.length > 0);
    names.add(name);
    const { exposure, vulnerability } = feature.properties.rema2018;
    assert.ok(Number.isFinite(exposure) && exposure > 0 && exposure < 1);
    assert.ok(Number.isFinite(vulnerability) && vulnerability > 0 && vulnerability < 1);
  }
  assert.equal(names.size, 30);

  const nyarugenge = districtContext(-1.9536, 30.0606);
  assert.ok(nyarugenge);
  assert.equal(nyarugenge.name, 'Nyarugenge');
  assert.equal(nyarugenge.exposure, 0.312);
  assert.equal(nyarugenge.vulnerability, 0.475);
  assert.equal(nyarugenge.year, 2018);
  assert.equal(nyarugenge.contextType, 'historical_district_baseline');

  assert.equal(districtContext(-2.5967, 29.7392)?.name, 'Huye');
  assert.equal(districtContext(-1.7023, 29.2562)?.name, 'Rubavu');
  assert.equal(districtContext(-1.2921, 30.3278)?.name, 'Nyagatare');
  assert.equal(districtContext(-2.4846, 28.9075)?.name, 'Rusizi');
  assert.equal(districtContext(-1.9403, 29.8739)?.name, 'Kamonyi');

  // Outside Rwanda -> null
  assert.equal(districtContext(0.3476, 32.5825), null);
  assert.equal(districtContext(-2.0, 28.85), null);
  assert.equal(districtContext(Number.NaN, 30.0), null);
});

// =========================================================================
// 5. COMBINED ASSESSMENT & REGRESSION GUARDS
// =========================================================================

test('locationAssessment: rejects out-of-Rwanda without calling providers; combines mock providers cleanly', async () => {
  let called = false;
  const out = await locationAssessment(0.3476, 32.5825, NOW, {
    power: async () => { called = true; throw new Error('should not call'); },
  });
  assert.equal(out, null);
  assert.equal(called, false);

  const combined = await locationAssessment(KIGALI.lat, KIGALI.lon, NOW, {
    power: async (lat, lon, now) => currentAssessment(lat, lon, makePowerDaily(), makePowerClimatology(), now),
    terrain: async () => null,
    spectral: async () => ({
      status: 'unconfigured',
      observation: null,
      reason: 'Sentinel Hub server credentials are not configured.',
      windowStart: '2026-11-06',
      windowEnd: '2026-12-05',
    }),
  });
  assert.ok(combined);
  assert.equal(combined.district.name, 'Nyarugenge');
  assert.equal(combined.terrain, null);
  assert.equal(combined.spectral, null);
  assert.equal(combined.spectralStatus, 'unconfigured');
  assert.notEqual(combined.flood, null);
  assert.notEqual(combined.drought, null);
});

test('Regression guards: null weather inputs trigger no alerts; moderate maps to medium; disabled legacy paths fail honestly', async () => {
  const noAlerts = generateWeatherAlerts({
    temperature: null,
    precipitation: null,
    humidity: null,
    soilMoisture: null,
    coordinates: KIGALI,
  });
  assert.equal(noAlerts.length, 0);

  assert.equal(normalizeRiskLevel('moderate'), 'medium');
  assert.equal(normalizeRiskLevel('high'), 'high');
  assert.equal(normalizeRiskLevel('low'), 'low');

  await assert.rejects(
    () => fetchSatelliteData(KIGALI.lat, KIGALI.lon, '2026-11-01', '2026-12-01'),
    /unavailable/i
  );

  const indices = await fetchClimateIndices(KIGALI.lat, KIGALI.lon, '2026-01-01', '2026-12-01');
  assert.equal(indices.metadata.status, 'unavailable');
  assert.equal(indices.spi.length, 0);
  assert.equal(indices.spei.length, 0);
  assert.equal(indices.pdsi.length, 0);

  // Agriculture recommendations must reject missing terrain or NDVI instead of using defaults
  await assert.rejects(
    () => getAgricultureRecommendations({ latitude: KIGALI.lat, longitude: KIGALI.lon }),
    /required/i
  );
  await assert.rejects(
    () => getAgricultureRecommendations({ latitude: KIGALI.lat, longitude: KIGALI.lon, elevation: 1500, ndvi: 1.5 }),
    /required/i
  );
});
