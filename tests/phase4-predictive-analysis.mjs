/**
 * Phase 4 Predictive Environmental Risk Analysis — Zero-Network Fixture Test Suite
 *
 * Run: node --test tests/phase4-predictive-analysis.mjs
 * Requires Node.js 22.15+. Makes ZERO real external network calls.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, resolve } from 'node:path';
import { registerHooks } from 'node:module';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('@/')) {
      const target = resolve(repoRoot, 'src', specifier.slice(2));
      for (const candidate of [target + '.ts', target + '.tsx', resolve(target, 'index.ts')]) {
        if (existsSync(candidate)) return nextResolve(pathToFileURL(candidate).href, context);
      }
    }
    if ((specifier.startsWith('./') || specifier.startsWith('../')) && context.parentURL) {
      const parentDir = dirname(fileURLToPath(context.parentURL));
      const target = resolve(parentDir, specifier);
      if (
        specifier.endsWith('.json') &&
        (target.startsWith(resolve(repoRoot, 'data')) || target.startsWith(resolve(repoRoot, 'src'))) &&
        existsSync(target)
      ) {
        return { url: pathToFileURL(target).href, shortCircuit: true, importAttributes: { type: 'json' } };
      }
      for (const candidate of [target + '.ts', target + '.tsx', resolve(target, 'index.ts')]) {
        if (existsSync(candidate)) return nextResolve(pathToFileURL(candidate).href, context);
      }
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.endsWith('/data/rwanda-districts.json') || url.endsWith('/prediction-evaluation-summary.json')) {
      const jsonText = readFileSync(fileURLToPath(url), 'utf8');
      return { format: 'module', shortCircuit: true, source: `export default ${jsonText};` };
    }
    return nextLoad(url, context);
  },
});

const { currentAssessment } = await import('../src/lib/data/current-assessment.ts');
const {
  parseNwpForecast,
  parseGlofasRiverForecast,
  parseSeasonalOutlook,
  readNwpForecast,
} = await import('../src/lib/data/forecast-inputs.ts');
const {
  predictFlood7d,
  predictDrought30d,
  FLOOD_7D_COEFFICIENTS,
  DROUGHT_30D_COEFFICIENTS,
} = await import('../src/lib/data/predictive-workflows.ts');
const { locationPrediction } = await import('../src/lib/server/location-prediction.ts');
const { evaluateRiskAlerts } = await import('../src/lib/alerts/alert-engine.ts');
const { buildReportCSV, buildReportHTML } = await import('../src/lib/reports/export-report.ts');
const { calculate30DayClimatePredictionSync } = await import('../src/lib/data/climate-prediction-30d.ts');

const DAY = 86_400_000;
const NOW = new Date('2026-12-05T10:00:00Z');
const KIGALI = { lat: -1.9536, lon: 30.0606 };

const addDays = (iso, d) => new Date(Date.parse(iso + 'T00:00:00Z') + d * DAY).toISOString().slice(0, 10);
const dayKey = ms => new Date(ms).toISOString().slice(0, 10).replaceAll('-', '');

function makePowerAssessment({ lagDays = 3, rainMm = 4.0, tempC = 20.5 } = {}) {
  const midnight = Date.UTC(NOW.getUTCFullYear(), NOW.getUTCMonth(), NOW.getUTCDate());
  const rain = {}, temp = {};
  for (let i = 0; i < 40; i++) {
    const ms = midnight - (40 - i) * DAY;
    const key = dayKey(ms);
    const daysBefore = 40 - i;
    rain[key] = daysBefore < lagDays ? -999.0 : rainMm;
    temp[key] = daysBefore < lagDays ? -999.0 : tempC;
  }
  const daily = {
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [Number(KIGALI.lon.toFixed(3)), Number(KIGALI.lat.toFixed(3)), 1550] },
    header: { sources: ['MERRA2', 'GEOSIT'], fill_value: -999.0, time_standard: 'LST' },
    parameters: { PRECTOTCORR: { units: 'mm/day' }, T2M: { units: 'C' } },
    properties: { parameter: { PRECTOTCORR: rain, T2M: temp } },
  };
  const clim = {
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [Number(KIGALI.lon.toFixed(3)), Number(KIGALI.lat.toFixed(3)), 1550] },
    header: {
      sources: ['MERRA2'],
      fill_value: -999.0,
      time_standard: 'LST',
      range: '30-year Meteorological and Solar Monthly & Annual Climatologies (January 1991 - December 2020)',
    },
    parameters: { PRECTOTCORR: { units: 'mm/day' }, T2M: { units: 'C' } },
    properties: {
      parameter: {
        PRECTOTCORR: { JAN: 3.0, FEB: 3.2, MAR: 4.8, APR: 5.5, MAY: 4.2, JUN: 1.4, JUL: 0.8, AUG: 1.5, SEP: 2.4, OCT: 3.6, NOV: 4.5, DEC: 3.0 },
        T2M: { JAN: 20.0, FEB: 20.5, MAR: 20.2, APR: 19.8, MAY: 19.5, JUN: 19.0, JUL: 19.2, AUG: 20.1, SEP: 20.6, OCT: 20.3, NOV: 19.5, DEC: 19.8 },
      },
    },
  };
  return currentAssessment(KIGALI.lat, KIGALI.lon, daily, clim, NOW);
}

function makeNwpPayload({ rainDaily = 6.0, tempDaily = 20.2, days = 16, lat = KIGALI.lat, lon = KIGALI.lon } = {}) {
  const issued = NOW.toISOString().slice(0, 10);
  const time = Array.from({ length: days }, (_, i) => addDays(issued, i));
  return {
    latitude: lat,
    longitude: lon,
    daily: {
      time,
      precipitation_sum: time.map((_, i) => (typeof rainDaily === 'function' ? rainDaily(i) : rainDaily)),
      temperature_2m_mean: time.map((_, i) => (typeof tempDaily === 'function' ? tempDaily(i) : tempDaily)),
      et0_fao_evapotranspiration: time.map(() => 4.1),
    },
    hourly: {
      soil_moisture_0_to_1cm: Array.from({ length: 24 }, () => 0.28),
    },
  };
}

function makeGlofasPayload({ pastVal = 2.0, fwdPeak = 4.2 } = {}) {
  const issued = NOW.toISOString().slice(0, 10);
  const time = [];
  const river_discharge_mean = [];
  for (let d = -6; d <= 7; d++) {
    time.push(addDays(issued, d));
    river_discharge_mean.push(d <= 0 ? pastVal : d === 4 ? fwdPeak : pastVal * 1.1);
  }
  return { latitude: KIGALI.lat, longitude: KIGALI.lon, daily: { time, river_discharge_mean } };
}

function makeSeasonalPayload({ rainDay = 2.5, tempDay = 20.8 } = {}) {
  const issued = NOW.toISOString().slice(0, 10);
  const time = Array.from({ length: 40 }, (_, i) => addDays(issued, i));
  const daily = { time };
  for (let m = 1; m <= 10; m++) {
    const suffix = String(m).padStart(2, '0');
    daily[`precipitation_sum_member${suffix}`] = time.map(() => rainDay + (m - 5) * 0.2);
    daily[`temperature_2m_mean_member${suffix}`] = time.map(() => tempDay + (m - 5) * 0.05);
  }
  return { latitude: KIGALI.lat, longitude: KIGALI.lon, daily };
}

// =========================================================================
// 1. FORECAST INPUT PARSER TESTS
// =========================================================================

test('forecast-inputs: parseNwpForecast, parseGlofasRiverForecast, parseSeasonalOutlook validate and reject bad payloads', async () => {
  const nwp = parseNwpForecast(makeNwpPayload(), KIGALI.lat, KIGALI.lon, NOW);
  assert.ok(nwp);
  assert.equal(nwp.daily.length, 15);
  assert.equal(nwp.daily[0].date, '2026-12-06');
  assert.equal(nwp.surfaceSoilMoistureM3M3, 0.28);

  // Mislocated NWP rejected
  assert.equal(parseNwpForecast(makeNwpPayload({ lat: 5.0 }), KIGALI.lat, KIGALI.lon, NOW), null);
  // Fewer than 7 forward days rejected
  assert.equal(parseNwpForecast(makeNwpPayload({ days: 5 }), KIGALI.lat, KIGALI.lon, NOW), null);
  // Timeout / HTTP 503 returns null safely
  assert.equal(await readNwpForecast(KIGALI.lat, KIGALI.lon, NOW, async () => { throw new Error('timeout'); }), null);

  const glofas = parseGlofasRiverForecast(makeGlofasPayload(), KIGALI.lat, KIGALI.lon, NOW);
  assert.ok(glofas);
  assert.equal(glofas.past7dMeanDischargeM3s, 2);
  assert.equal(glofas.forecast7dPeakDischargeM3s, 4.2);
  assert.equal(glofas.peakToRecentRatio, 2.1);

  const seasonal = parseSeasonalOutlook(makeSeasonalPayload(), KIGALI.lat, KIGALI.lon, NOW);
  assert.ok(seasonal);
  assert.equal(seasonal.memberCount, 10);
  assert.equal(seasonal.window.from, '2026-12-22');
  assert.equal(seasonal.window.to, '2027-01-04');
  assert.ok(seasonal.rainSumMm.p25 <= seasonal.rainSumMm.median);
  assert.ok(seasonal.rainSumMm.median <= seasonal.rainSumMm.p75);
});

// =========================================================================
// 2. 7-DAY FLOOD PREDICTION WORKFLOW
// =========================================================================

test('predictFlood7d: ordinary, extreme, missing/stale inputs, determinism, all 10 spec fields and zero artificial confidence', () => {
  const assessment = makePowerAssessment({ lagDays: 3, rainMm: 5.0 });
  const nwp = parseNwpForecast(makeNwpPayload({ rainDaily: 10.0 }), KIGALI.lat, KIGALI.lon, NOW);
  const glofas = parseGlofasRiverForecast(makeGlofasPayload(), KIGALI.lat, KIGALI.lon, NOW);

  const res = predictFlood7d({ assessment, nwp, glofas, now: NOW });
  assert.equal(res.analysisType, 'prediction');
  assert.equal(res.hazard, 'flood');
  assert.equal(res.method, 'ISI-flood-predict-7d-v1');
  assert.equal(res.horizonDays, 7);
  assert.equal(res.status, 'experimental_evaluated');
  assert.equal(res.targetWindow.from, '2026-12-06');
  assert.equal(res.targetWindow.to, '2026-12-12');
  assert.equal(res.dailyForecast.length, 7);

  // Exact deployed Ridge formula check:
  // F_peak = 10, F_7d = 70, A_7d = 35, Clim_7d = 7 * 3.0 = 21
  const expected = Number(
    Math.min(
      1,
      Math.max(
        0,
        FLOOD_7D_COEFFICIENTS.intercept +
          FLOOD_7D_COEFFICIENTS.forecastPeakDailyNorm * (10 / 50) +
          FLOOD_7D_COEFFICIENTS.forecastTotal7dNorm * (70 / 100) +
          FLOOD_7D_COEFFICIENTS.antecedent7dNorm * (35 / 100) +
          FLOOD_7D_COEFFICIENTS.climatology7dNorm * (21 / 100)
      )
    ).toFixed(4)
  );
  assert.equal(res.score, expected);
  assert.equal(res.classification, 'moderate');
  assert.equal('confidence' in res, false); // No artificial confidence field!

  // Deterministic across repeated runs
  assert.deepEqual(predictFlood7d({ assessment, nwp, glofas, now: NOW }), res);

  // Extreme wet forecast -> high classification (>= 0.65 calibrated high threshold)
  const extremeNwp = parseNwpForecast(makeNwpPayload({ rainDaily: 55.0 }), KIGALI.lat, KIGALI.lon, NOW);
  const extremeRes = predictFlood7d({
    assessment: makePowerAssessment({ lagDays: 2, rainMm: 20.0 }),
    nwp: extremeNwp,
    now: NOW,
  });
  assert.ok(extremeRes.score !== null && extremeRes.score >= 0.65);
  assert.equal(extremeRes.classification, 'high');

  // Missing NWP -> unavailable (null), never low risk
  const noNwp = predictFlood7d({ assessment, nwp: null, now: NOW });
  assert.equal(noNwp.score, null);
  assert.equal(noNwp.classification, 'unavailable');
  assert.equal(noNwp.status, 'unavailable');
  assert.ok(noNwp.missingInputs.length > 0);

  // Stale NASA POWER (>10d lag) -> unavailable (null)
  const staleRes = predictFlood7d({ assessment: makePowerAssessment({ lagDays: 15 }), nwp, now: NOW });
  assert.equal(staleRes.score, null);
  assert.equal(staleRes.status, 'unavailable');
});

// =========================================================================
// 3. 30-DAY DROUGHT PREDICTION WORKFLOW
// =========================================================================

test('predictDrought30d: distinct 30-day horizon, exact equations, extreme dry/wet, stale/missing handling', () => {
  const dryAssessment = makePowerAssessment({ lagDays: 3, rainMm: 0.2, tempC: 22.8 });
  const dryNwp = parseNwpForecast(makeNwpPayload({ rainDaily: 0.1, tempDaily: 23.0 }), KIGALI.lat, KIGALI.lon, NOW);
  const seasonal = parseSeasonalOutlook(makeSeasonalPayload({ rainDay: 1.0 }), KIGALI.lat, KIGALI.lon, NOW);

  const res = predictDrought30d({ assessment: dryAssessment, nwp: dryNwp, seasonal, now: NOW });
  assert.equal(res.analysisType, 'prediction');
  assert.equal(res.hazard, 'drought');
  assert.equal(res.method, 'ISI-drought-predict-30d-v1');
  assert.equal(res.horizonDays, 30);
  assert.equal(res.targetWindow.from, '2026-12-06');
  assert.equal(res.targetWindow.to, '2027-01-04');
  assert.equal(res.status, 'experimental_evaluated');
  assert.ok(res.score !== null && res.score >= 0.4);
  assert.ok(res.cumulative60dScore !== null && res.cumulative60dScore >= 0.5);
  assert.equal('confidence' in res, false);

  // Exact formula check on future30d
  const w = DROUGHT_30D_COEFFICIENTS.future30d;
  const thermalStress = Math.min(1, Math.max(0, Math.max(res.inputs.antecedent30dTempAnomalyC, res.inputs.nwp7dTempAnomalyC) / 3));
  const expected30 = Number(
    Math.min(
      1,
      Math.max(
        0,
        w.intercept +
          w.antecedentDrought30 * res.inputs.antecedent30dDroughtScore +
          w.nwpDeficit7d * res.inputs.nwp7dRainDeficitFraction +
          w.thermalStress * thermalStress +
          w.targetClim30Norm * (res.inputs.target30dClimatologyRainMm / 150)
      )
    ).toFixed(4)
  );
  assert.equal(res.score, expected30);

  // Missing NWP -> unavailable (null)
  const noNwp = predictDrought30d({ assessment: dryAssessment, nwp: null, now: NOW });
  assert.equal(noNwp.score, null);
  assert.equal(noNwp.cumulative60dScore, null);
  assert.equal(noNwp.status, 'unavailable');

  // Stale antecedent -> unavailable (null)
  const stale = predictDrought30d({ assessment: makePowerAssessment({ lagDays: 14 }), nwp: dryNwp, now: NOW });
  assert.equal(stale.score, null);
  assert.equal(stale.status, 'unavailable');
});

// =========================================================================
// 4. ORCHESTRATOR, CHRONOLOGICAL EVALUATION INTEGRITY & STORED-RECORD SEPARATION
// =========================================================================

test('locationPrediction: rejects outside Rwanda without provider calls; cleanly separates assessment vs prediction', async () => {
  let called = false;
  const outside = await locationPrediction(0.34, 32.58, NOW, {
    power: async () => { called = true; throw new Error('should not call'); },
  });
  assert.equal(outside, null);
  assert.equal(called, false);

  const combined = await locationPrediction(KIGALI.lat, KIGALI.lon, NOW, {
    power: async () => makePowerAssessment(),
    nwp: async () => parseNwpForecast(makeNwpPayload(), KIGALI.lat, KIGALI.lon, NOW),
    glofas: async () => parseGlofasRiverForecast(makeGlofasPayload(), KIGALI.lat, KIGALI.lon, NOW),
    seasonal: async () => parseSeasonalOutlook(makeSeasonalPayload(), KIGALI.lat, KIGALI.lon, NOW),
    terrain: async () => null,
    spectral: async () => ({ status: 'unconfigured', observation: null, reason: 'Unconfigured', windowStart: '2026-11-06', windowEnd: '2026-12-05' }),
  });

  assert.ok(combined);
  assert.equal(combined.analysisType, 'prediction');
  assert.equal(combined.district.name, 'Nyarugenge');
  assert.equal(combined.district.year, 2018);
  assert.equal(combined.flood.horizonDays, 7);
  assert.equal(combined.drought.horizonDays, 30);
  assert.notEqual(combined.flood.horizonDays, combined.drought.horizonDays);
});

test('chronological evaluation summary: zero future leakage buffers and positive baseline skill across all 5 provinces', () => {
  const summary = JSON.parse(readFileSync(resolve(repoRoot, 'src/lib/data/prediction-evaluation-summary.json'), 'utf8'));
  assert.equal(summary.stationsEvaluated.length, 5);

  // Verify strict chronological separation + anti-leakage buffers
  const floodTrainEnd = summary.flood7dPowerTruth.trainPeriod.split(' to ')[1];
  const floodTestStart = summary.flood7dPowerTruth.testPeriod.split(' to ')[0];
  assert.ok((Date.parse(floodTestStart) - Date.parse(floodTrainEnd)) / DAY >= 7);

  const droughtTrainEnd = summary.drought30dFuturePowerTruth.trainPeriod.split(' to ')[1];
  const droughtTestStart = summary.drought30dFuturePowerTruth.testPeriod.split(' to ')[0];
  assert.ok((Date.parse(droughtTestStart) - Date.parse(droughtTrainEnd)) / DAY >= 30);

  // Verify positive skill vs BOTH Climatology and Persistence
  assert.ok(summary.flood7dPowerTruth.model.skillScoreVsClimatology > 0.25);
  assert.ok(summary.flood7dPowerTruth.model.skillScoreVsPersistence > 0.35);
  assert.ok(summary.flood7dEra5Truth.model.skillScoreVsClimatology > 0.35);
  assert.ok(summary.flood7dEra5Truth.model.skillScoreVsPersistence > 0.50);
  assert.ok(summary.drought30dFuturePowerTruth.model.skillScoreVsClimatology > 0.10);
  assert.ok(summary.drought30dFuturePowerTruth.model.skillScoreVsPersistence > 0.40);
  assert.ok(summary.drought60dCumulativeAtDay30PowerTruth.model.skillScoreVsClimatology > 0.50);
  assert.ok(summary.drought60dCumulativeAtDay30PowerTruth.model.skillScoreVsPersistence > 0.25);
});

test('stored alerts, reports & legacy guards: distinguish assessment vs prediction and block synthetic fallback', () => {
  const assessAlerts = evaluateRiskAlerts({
    lat: KIGALI.lat,
    lon: KIGALI.lon,
    floodScore: 0.85,
    droughtScore: 0.2,
    analysisType: 'assessment',
    method: 'ISI-hazard-screen-v1',
  });
  assert.equal(assessAlerts.length, 1);
  assert.equal(assessAlerts[0].analysisType, 'assessment');

  const predAlerts = evaluateRiskAlerts({
    lat: KIGALI.lat,
    lon: KIGALI.lon,
    floodScore: 0.85,
    droughtScore: 0.2,
    analysisType: 'prediction',
    method: 'ISI-flood-predict-7d-v1',
    horizonDays: 7,
  });
  assert.equal(predAlerts.length, 1);
  assert.equal(predAlerts[0].analysisType, 'prediction');
  assert.equal(predAlerts[0].horizonDays, 7);
  assert.match(predAlerts[0].message, /Experimental future prediction \(7d horizon\)/);

  const reportPayload = {
    location: 'Nyarugenge (-1.9536, 30.0606)',
    floodRisk: 0.25,
    droughtRisk: 0.31,
    assessment: 'Current assessment details.',
    timestamp: NOW.toISOString(),
    timeRange: '2026-11-03 to 2026-12-02',
    prediction: {
      generatedAt: NOW.toISOString(),
      flood7d: {
        score: 0.41,
        classification: 'moderate',
        targetWindow: '2026-12-06 to 2026-12-12 (7 days)',
        method: 'ISI-flood-predict-7d-v1',
        summary: 'Experimental 7-day flood screen.',
      },
      drought30d: {
        score: 0.22,
        classification: 'low',
        targetWindow: '2026-12-06 to 2027-01-04 (30 days)',
        method: 'ISI-drought-predict-30d-v1',
        summary: 'Experimental 30-day drought screen.',
      },
    },
  };
  const csv = buildReportCSV(reportPayload);
  assert.match(csv, /"assessment"/);
  assert.match(csv, /"prediction","flood","7 days"/);
  assert.match(csv, /"prediction","drought","30 days"/);

  const html = buildReportHTML(reportPayload);
  assert.match(html, /Section 1 — Current Environmental Hazard Assessment/);
  assert.match(html, /Section 2 — Experimental Future Risk Predictions/);

  // Legacy 30d heuristic no longer invents sine/cosine rainfall when omitted
  assert.throws(
    () => calculate30DayClimatePredictionSync({ latitude: KIGALI.lat, longitude: KIGALI.lon }),
    /Observed 30-day rainfall and temperature series are required/
  );
});
