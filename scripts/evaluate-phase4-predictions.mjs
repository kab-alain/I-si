#!/usr/bin/env node
/**
 * Phase 4 Reproducible Chronological Evaluation Script
 *
 * Fetches (or reads cached) historical data across 5 representative Rwanda districts
 * (one per province: Nyarugenge, Huye, Rubavu, Musanze, Nyagatare):
 *   - NASA POWER daily PRECTOTCORR & T2M (2024-01-01 .. 2026-11-25) + 1991-2020 climatology
 *   - Open-Meteo ERA5 Archive daily precipitation_sum & temperature_2m_mean
 *   - Open-Meteo Previous Runs API hourly lead-day 1..7 operational forecasts (zero future leakage)
 *
 * Evaluates the exact deployed Phase 4 coefficients (`ISI-flood-predict-7d-v1` and
 * `ISI-drought-predict-30d-v1`) on strictly chronological held-out test periods separated
 * by 7-day (flood) and 31-day (drought) anti-leakage buffers, comparing against
 * Seasonal Climatology and Persistence baselines.
 *
 * Usage:
 *   node scripts/evaluate-phase4-predictions.mjs [--cache path/to/rwanda-eval-data.json] [--write-summary]
 */

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const cacheIdx = args.indexOf('--cache');
const cachePath = cacheIdx >= 0 ? args[cacheIdx + 1] : null;
const writeSummary = args.includes('--write-summary');

const STATIONS = [
  { id: 'nyarugenge', name: 'Nyarugenge (Kigali)', province: 'Kigali City', lat: -1.9536, lon: 30.0606 },
  { id: 'huye', name: 'Huye', province: 'Southern', lat: -2.5967, lon: 29.7392 },
  { id: 'rubavu', name: 'Rubavu', province: 'Western', lat: -1.7023, lon: 29.2562 },
  { id: 'musanze', name: 'Musanze', province: 'Northern', lat: -1.4998, lon: 29.6349 },
  { id: 'nyagatare', name: 'Nyagatare', province: 'Eastern', lat: -1.2921, lon: 30.3278 },
];

const DAY = 86_400_000;
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const clamp01 = v => Math.min(1, Math.max(0, v));
const addDays = (iso, d) => new Date(Date.parse(iso + 'T00:00:00Z') + d * DAY).toISOString().slice(0, 10);
const monthOf = iso => MONTHS[Number(iso.slice(5, 7)) - 1];

// Deployed transparent coefficients calibrated via Ridge regression on training split only
const FLOOD_W = [0.002, 0.057, 0.414, 0.106, 0.391];
const DROUGHT_FUTURE_W = [0.292, 0.053, 0.247, 0.034, -0.243];
const DROUGHT_CUMUL_W = [0.248, 0.389, 0.115, 0.018, -0.129];

const predLin = (w, x) => clamp01(w.reduce((s, wi, i) => s + wi * x[i], 0));

async function fetchJson(url, retries = 4) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(60000) });
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
      return await res.json();
    } catch (err) {
      if (attempt === retries) throw err;
      await new Promise(r => setTimeout(r, 1500 * attempt));
    }
  }
}

function aggHourly(times, values, mode) {
  const sums = {}, counts = {};
  for (let i = 0; i < times.length; i++) {
    const v = values[i];
    if (typeof v !== 'number' || !Number.isFinite(v)) continue;
    const d = times[i].slice(0, 10);
    sums[d] = (sums[d] || 0) + v;
    counts[d] = (counts[d] || 0) + 1;
  }
  const out = {};
  for (const [d, total] of Object.entries(sums)) {
    if (counts[d] === 24) out[d] = Number((mode === 'mean' ? total / 24 : total).toFixed(2));
  }
  return out;
}

async function loadDataset() {
  if (cachePath && existsSync(cachePath)) {
    return JSON.parse(readFileSync(cachePath, 'utf8'));
  }
  const dataset = {};
  for (const st of STATIONS) {
    console.log('Fetching live archive for', st.name, '...');
    const powerDaily = await fetchJson(
      `https://power.larc.nasa.gov/api/temporal/daily/point?parameters=PRECTOTCORR,T2M&community=AG&latitude=${st.lat}&longitude=${st.lon}&start=20240101&end=20261125&format=JSON`
    );
    const powerClim = await fetchJson(
      `https://power.larc.nasa.gov/api/temporal/climatology/point?parameters=PRECTOTCORR,T2M&community=AG&latitude=${st.lat}&longitude=${st.lon}&start=1991&end=2020&format=JSON`
    );
    const era5 = await fetchJson(
      `https://archive-api.open-meteo.com/v1/archive?latitude=${st.lat}&longitude=${st.lon}&start_date=2024-01-01&end_date=2026-11-25&daily=precipitation_sum,temperature_2m_mean&timezone=UTC`
    );
    const prevRainByLead = { 1: {}, 2: {}, 3: {}, 4: {}, 5: {}, 6: {}, 7: {} };
    const prevTempByLead = { 1: {}, 3: {}, 5: {}, 7: {} };
    const rainVars = [1, 2, 3, 4, 5, 6, 7].map(d => `precipitation_previous_day${d}`).join(',');
    const tempVars = [1, 3, 5, 7].map(d => `temperature_2m_previous_day${d}`).join(',');
    for (const [s, e] of [['2024-03-01', '2024-12-31'], ['2025-01-01', '2025-12-31'], ['2026-01-01', '2026-11-25']]) {
      const pj = await fetchJson(
        `https://previous-runs-api.open-meteo.com/v1/forecast?latitude=${st.lat}&longitude=${st.lon}&hourly=${rainVars},${tempVars}&start_date=${s}&end_date=${e}&timezone=UTC`
      );
      for (const k of [1, 2, 3, 4, 5, 6, 7]) {
        Object.assign(prevRainByLead[k], aggHourly(pj.hourly.time, pj.hourly[`precipitation_previous_day${k}`], 'sum'));
      }
      for (const k of [1, 3, 5, 7]) {
        Object.assign(prevTempByLead[k], aggHourly(pj.hourly.time, pj.hourly[`temperature_2m_previous_day${k}`], 'mean'));
      }
    }
    const pRain = {}, pTemp = {};
    const fill = powerDaily.header.fill_value;
    for (const [k, v] of Object.entries(powerDaily.properties.parameter.PRECTOTCORR)) {
      if (typeof v === 'number' && v !== fill && v >= 0) pRain[`${k.slice(0, 4)}-${k.slice(4, 6)}-${k.slice(6, 8)}`] = v;
    }
    for (const [k, v] of Object.entries(powerDaily.properties.parameter.T2M)) {
      if (typeof v === 'number' && v !== fill && v >= -90) pTemp[`${k.slice(0, 4)}-${k.slice(4, 6)}-${k.slice(6, 8)}`] = v;
    }
    const era5Rain = {}, era5Temp = {};
    for (let i = 0; i < era5.daily.time.length; i++) {
      const d = era5.daily.time[i];
      if (typeof era5.daily.precipitation_sum[i] === 'number') era5Rain[d] = era5.daily.precipitation_sum[i];
      if (typeof era5.daily.temperature_2m_mean[i] === 'number') era5Temp[d] = era5.daily.temperature_2m_mean[i];
    }
    dataset[st.id] = {
      meta: st,
      climRain: powerClim.properties.parameter.PRECTOTCORR,
      climTemp: powerClim.properties.parameter.T2M,
      powerRain: pRain,
      powerTemp: pTemp,
      era5Rain,
      era5Temp,
      prevRainByLead,
      prevTempByLead,
    };
  }
  if (cachePath) writeFileSync(cachePath, JSON.stringify(dataset));
  return dataset;
}

function evalMetrics(yT, yP, yClim, yPers, thresh = 0.4) {
  const n = yT.length;
  let mae = 0, mse = 0, mseC = 0, mseP = 0, bias = 0, sT = 0, sP = 0;
  for (let i = 0; i < n; i++) {
    const e = yP[i] - yT[i];
    mae += Math.abs(e); mse += e * e; bias += e;
    mseC += (yClim[i] - yT[i]) ** 2;
    mseP += (yPers[i] - yT[i]) ** 2;
    sT += yT[i]; sP += yP[i];
  }
  const mT = sT / n, mP = sP / n;
  let cov = 0, vT = 0, vP = 0, tp = 0, fp = 0, fn = 0;
  for (let i = 0; i < n; i++) {
    cov += (yT[i] - mT) * (yP[i] - mP);
    vT += (yT[i] - mT) ** 2;
    vP += (yP[i] - mP) ** 2;
    const a = yT[i] >= thresh, p = yP[i] >= thresh;
    if (a && p) tp++; else if (!a && p) fp++; else if (a && !p) fn++;
  }
  const r = vT > 0 && vP > 0 ? cov / Math.sqrt(vT * vP) : 0;
  const prec = tp + fp > 0 ? tp / (tp + fp) : 0;
  const rec = tp + fn > 0 ? tp / (tp + fn) : 0;
  const f1 = prec + rec > 0 ? (2 * prec * rec) / (prec + rec) : 0;
  const csi = tp + fp + fn > 0 ? tp / (tp + fp + fn) : 0;
  return {
    n,
    mae: +((mae / n).toFixed(4)),
    rmse: +(Math.sqrt(mse / n).toFixed(4)),
    bias: +((bias / n).toFixed(4)),
    pearsonR: +(r.toFixed(4)),
    skillScoreVsClimatology: +((1 - mse / mseC).toFixed(4)),
    skillScoreVsPersistence: +((1 - mse / mseP).toFixed(4)),
    triggerThreshold: thresh,
    observedEventRate: +(((tp + fn) / n).toFixed(4)),
    precision: +(prec.toFixed(3)),
    recall: +(rec.toFixed(3)),
    f1: +(f1.toFixed(3)),
    csi: +(csi.toFixed(3)),
  };
}

const floodScreen = arr => 0.5 * clamp01(Math.max(...arr) / 50) + 0.5 * clamp01(arr.reduce((a, b) => a + b, 0) / 100);

function windowDrought(st, startIso, lenDays) {
  let rSum = 0, nSum = 0, tSum = 0, tnSum = 0;
  for (let i = 0; i < lenDays; i++) {
    const dd = addDays(startIso, i);
    const r = st.powerRain[dd], t = st.powerTemp[dd];
    if (r === undefined || t === undefined) return null;
    const m = monthOf(dd);
    rSum += r; nSum += st.climRain[m];
    tSum += t; tnSum += st.climTemp[m];
  }
  const def = nSum > 0 ? 1 - rSum / nSum : 0;
  const anom = (tSum - tnSum) / lenDays;
  return { score: 0.8 * clamp01(def) + 0.2 * clamp01(anom / 3), def, anom, rSum, nSum };
}

const DATA = await loadDataset();

function runFloodEval(truthKey) {
  const train = [], test = [];
  for (const st of Object.values(DATA)) {
    const truthRain = truthKey === 'power' ? st.powerRain : st.era5Rain;
    let d = '2024-03-15';
    while (d <= '2026-11-17') {
      const fDays = [], tDays = [], aDays = [], persDays = [], cDays = [];
      let ok = true;
      for (let k = 1; k <= 7; k++) {
        const td = addDays(d, k);
        const fv = st.prevRainByLead[k][td], tv = truthRain[td];
        if (fv === undefined || tv === undefined) { ok = false; break; }
        fDays.push(fv); tDays.push(tv); cDays.push(st.climRain[monthOf(td)]);
      }
      for (let k = 9; k >= 3; k--) {
        const av = st.powerRain[addDays(d, -k)];
        if (av === undefined) { ok = false; break; }
        aDays.push(av);
      }
      for (let k = 6; k >= 0; k--) {
        const pv = truthRain[addDays(d, -k)];
        if (pv === undefined) { ok = false; break; }
        persDays.push(pv);
      }
      if (ok) {
        const s = {
          station: st.meta.name,
          month: monthOf(addDays(d, 4)),
          y: floodScreen(tDays),
          rawNwp: floodScreen(fDays),
          pers: floodScreen(truthKey === 'power' ? aDays : persDays),
          x: [1, clamp01(Math.max(...fDays) / 50), clamp01(fDays.reduce((a, b) => a + b, 0) / 100),
              clamp01(aDays.reduce((a, b) => a + b, 0) / 100), clamp01(cDays.reduce((a, b) => a + b, 0) / 100)],
        };
        if (d <= '2025-06-30') train.push(s);
        else if (d >= '2025-07-08') test.push(s);
      }
      d = addDays(d, 1);
    }
  }
  const mm = {};
  for (const m of MONTHS) {
    const vs = train.filter(s => s.month === m).map(s => s.y);
    mm[m] = vs.reduce((a, b) => a + b, 0) / vs.length;
  }
  const yT = test.map(s => s.y), yC = test.map(s => mm[s.month]), yP = test.map(s => s.pers);
  const perStation = {};
  for (const st of Object.values(DATA)) {
    const sub = test.filter(s => s.station === st.meta.name);
    perStation[st.meta.name] = evalMetrics(sub.map(s => s.y), sub.map(s => predLin(FLOOD_W, s.x)), sub.map(s => mm[s.month]), sub.map(s => s.pers), 0.4);
  }
  return {
    trainPeriod: '2024-03-15 to 2025-06-30',
    bufferGap: '2025-07-01 to 2025-07-07 (7 days)',
    testPeriod: '2025-07-08 to 2026-11-17',
    trainSamples: train.length,
    testSamples: test.length,
    model: evalMetrics(yT, test.map(s => predLin(FLOOD_W, s.x)), yC, yP, 0.4),
    rawNwp: evalMetrics(yT, test.map(s => s.rawNwp), yC, yP, 0.4),
    climatologyBaseline: evalMetrics(yT, yC, yC, yP, 0.4),
    persistenceBaseline: evalMetrics(yT, yP, yC, yP, 0.4),
    perStation,
  };
}

function runDroughtEval(mode) {
  const train = [], test = [];
  const W = mode === 'future30d' ? DROUGHT_FUTURE_W : DROUGHT_CUMUL_W;
  for (const st of Object.values(DATA)) {
    let d = '2024-03-15';
    while (d <= '2026-10-25') {
      const ant30 = windowDrought(st, addDays(d, -32), 30);
      const tgt = mode === 'future30d' ? windowDrought(st, addDays(d, 1), 30) : windowDrought(st, addDays(d, -29), 60);
      let fRain7 = 0, cRain7 = 0, fTempAnom = 0, ok = Boolean(ant30 && tgt);
      if (ok) {
        for (let k = 1; k <= 7; k++) {
          const td = addDays(d, k);
          const v = st.prevRainByLead[k][td];
          if (v === undefined) { ok = false; break; }
          fRain7 += v; cRain7 += st.climRain[monthOf(td)];
        }
      }
      if (ok) {
        for (const k of [1, 3, 5, 7]) {
          const td = addDays(d, k);
          const tv = st.prevTempByLead[k][td];
          if (tv === undefined) { ok = false; break; }
          fTempAnom += tv - st.climTemp[monthOf(td)];
        }
        fTempAnom /= 4;
      }
      if (ok) {
        const fDef7 = cRain7 > 0 ? clamp01(1 - fRain7 / cRain7) : 0;
        const s = {
          station: st.meta.name,
          month: monthOf(addDays(d, 15)),
          y: tgt.score,
          pers: ant30.score,
          x: [1, ant30.score, fDef7, clamp01(Math.max(ant30.anom, fTempAnom) / 3), tgt.nSum / 150],
        };
        if (d <= '2025-05-31') train.push(s);
        else if (d >= '2025-07-02') test.push(s);
      }
      d = addDays(d, 1);
    }
  }
  const mm = {};
  for (const m of MONTHS) {
    const vs = train.filter(s => s.month === m).map(s => s.y);
    mm[m] = vs.reduce((a, b) => a + b, 0) / vs.length;
  }
  const yT = test.map(s => s.y), yC = test.map(s => mm[s.month]), yP = test.map(s => s.pers);
  const perStation = {};
  for (const st of Object.values(DATA)) {
    const sub = test.filter(s => s.station === st.meta.name);
    perStation[st.meta.name] = evalMetrics(sub.map(s => s.y), sub.map(s => predLin(W, s.x)), sub.map(s => mm[s.month]), sub.map(s => s.pers), 0.4);
  }
  return {
    trainPeriod: '2024-03-15 to 2025-05-31',
    bufferGap: '2025-06-01 to 2025-07-01 (31 days)',
    testPeriod: '2025-07-02 to 2026-10-25',
    trainSamples: train.length,
    testSamples: test.length,
    model: evalMetrics(yT, test.map(s => predLin(W, s.x)), yC, yP, 0.4),
    climatologyBaseline: evalMetrics(yT, yC, yC, yP, 0.4),
    persistenceBaseline: evalMetrics(yT, yP, yC, yP, 0.4),
    perStation,
  };
}

const summary = {
  generatedOn: new Date().toISOString().slice(0, 10),
  stationsEvaluated: STATIONS,
  flood7dPowerTruth: runFloodEval('power'),
  flood7dEra5Truth: runFloodEval('era5'),
  drought30dFuturePowerTruth: runDroughtEval('future30d'),
  drought60dCumulativeAtDay30PowerTruth: runDroughtEval('cumul60d'),
};

if (writeSummary) {
  const outFile = resolve('src/lib/data/prediction-evaluation-summary.json');
  writeFileSync(outFile, JSON.stringify(summary, null, 2));
  console.log('Wrote evaluation summary to', outFile);
}

console.log(JSON.stringify({
  flood7dPower: summary.flood7dPowerTruth.model,
  flood7dEra5: summary.flood7dEra5Truth.model,
  drought30dFuture: summary.drought30dFuturePowerTruth.model,
  drought60dCumulative: summary.drought60dCumulativeAtDay30PowerTruth.model,
}, null, 2));
