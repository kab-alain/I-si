/**
 * Chronological Multi-Model Training & Benchmarking Pipeline (Module 3).
 *
 * Trains and compares Ridge Linear Regression, Gradient Boosted Decision Trees (GBDT),
 * and Random Forest against Climatology and Persistence baselines across representative
 * Rwanda districts (2 per province = 10 districts by default) using strictly chronological
 * train -> anti-leakage buffer -> held-out test splits.
 */

import {
  clamp01,
  evaluatePredictions,
  ML_MODEL_LABELS,
  predictWithArtifact,
  trainGBDT,
  trainRandomForest,
  trainRidge,
  tuneTriggerThreshold,
  type EvaluationMetrics,
  type MlModelFamily,
  type ModelBenchmarkEntry,
  type TrainedModelArtifact,
} from './models';

export interface CalibrationStation {
  id: string;
  name: string;
  province: string;
  lat: number;
  lon: number;
}

/** 10 representative Rwanda districts (2 per province) for multi-model calibration & evaluation */
export const CALIBRATION_STATIONS: readonly CalibrationStation[] = [
  { id: 'nyarugenge', name: 'Nyarugenge (Kigali)', province: 'Kigali City', lat: -1.9536, lon: 30.0606 },
  { id: 'gasabo', name: 'Gasabo', province: 'Kigali City', lat: -1.8944, lon: 30.1127 },
  { id: 'huye', name: 'Huye', province: 'Southern', lat: -2.5967, lon: 29.7392 },
  { id: 'muhanga', name: 'Muhanga', province: 'Southern', lat: -2.0757, lon: 29.7567 },
  { id: 'rubavu', name: 'Rubavu', province: 'Western', lat: -1.7023, lon: 29.2562 },
  { id: 'rusizi', name: 'Rusizi', province: 'Western', lat: -2.4846, lon: 28.9075 },
  { id: 'musanze', name: 'Musanze', province: 'Northern', lat: -1.4998, lon: 29.6349 },
  { id: 'gicumbi', name: 'Gicumbi', province: 'Northern', lat: -1.5763, lon: 30.0675 },
  { id: 'nyagatare', name: 'Nyagatare', province: 'Eastern', lat: -1.2921, lon: 30.3278 },
  { id: 'bugesera', name: 'Bugesera', province: 'Eastern', lat: -2.2315, lon: 30.1578 },
];

export const FLOOD_7D_FEATURES = [
  'forecastPeakDailyNorm',
  'forecastTotal7dNorm',
  'antecedent7dNorm',
  'climatology7dNorm',
] as const;

export const DROUGHT_30D_FEATURES = [
  'antecedentDrought30',
  'nwpDeficit7d',
  'thermalStress',
  'targetClim30Norm',
] as const;

export interface HazardBenchmarkSuite {
  trainPeriod: string;
  bufferGap: string;
  testPeriod: string;
  trainSamples: number;
  testSamples: number;
  bestByRmse: MlModelFamily;
  bestByF1: MlModelFamily;
  models: ModelBenchmarkEntry[];
  perStation: Record<string, Record<MlModelFamily, EvaluationMetrics>>;
  artifacts: Record<MlModelFamily, TrainedModelArtifact>;
  tunedThresholds: Record<MlModelFamily, number>;
}

export interface MlModelRegistryState {
  version: string;
  activeModel: MlModelFamily;
  trainedAt: string;
  trainedBy: string;
  trainingSource: string;
  stationsEvaluated: CalibrationStation[];
  flood7d: HazardBenchmarkSuite;
  drought30dFuture: HazardBenchmarkSuite;
  drought60dCumulative: HazardBenchmarkSuite;
}

const DAY_MS = 86_400_000;
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'] as const;

function addDays(iso: string, days: number): string {
  return new Date(Date.parse(iso + 'T00:00:00Z') + days * DAY_MS).toISOString().slice(0, 10);
}

function monthOf(iso: string): (typeof MONTHS)[number] {
  return MONTHS[Number(iso.slice(5, 7)) - 1];
}

function floodScreenScore(rain7: number[]): number {
  const peak = Math.max(...rain7);
  const total = rain7.reduce((s, v) => s + v, 0);
  return 0.5 * clamp01(peak / 50) + 0.5 * clamp01(total / 100);
}

function droughtScreenScore(rain30: number[], normal30: number, tempAnom30: number): number {
  const total = rain30.reduce((s, v) => s + v, 0);
  const deficit = normal30 > 0 ? clamp01((normal30 - total) / normal30) : 0;
  const thermal = clamp01(Math.max(0, tempAnom30) / 3);
  return clamp01(0.7 * deficit + 0.3 * thermal);
}

interface StationArchive {
  meta: CalibrationStation;
  climRain: Record<string, number>;
  climTemp: Record<string, number>;
  powerRain: Record<string, number>;
  powerTemp: Record<string, number>;
  era5Rain: Record<string, number>;
  era5Temp: Record<string, number>;
}

async function fetchJsonWithRetry(url: string, retries = 3): Promise<unknown> {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(45000), cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      if (attempt === retries) throw err;
      await new Promise((r) => setTimeout(r, 800 * attempt));
    }
  }
  throw new Error('Unreachable');
}

async function fetchStationArchive(station: CalibrationStation, startIso: string, endIso: string): Promise<StationArchive> {
  const startCompact = startIso.replaceAll('-', '');
  const endCompact = endIso.replaceAll('-', '');

  const [powerDailyRaw, powerClimRaw, era5Raw] = await Promise.all([
    fetchJsonWithRetry(
      `https://power.larc.nasa.gov/api/temporal/daily/point?parameters=PRECTOTCORR,T2M&community=AG&latitude=${station.lat}&longitude=${station.lon}&start=${startCompact}&end=${endCompact}&format=JSON`
    ),
    fetchJsonWithRetry(
      `https://power.larc.nasa.gov/api/temporal/climatology/point?parameters=PRECTOTCORR,T2M&community=AG&latitude=${station.lat}&longitude=${station.lon}&start=1991&end=2020&format=JSON`
    ),
    fetchJsonWithRetry(
      `https://archive-api.open-meteo.com/v1/archive?latitude=${station.lat}&longitude=${station.lon}&start_date=${startIso}&end_date=${endIso}&daily=precipitation_sum,temperature_2m_mean&timezone=UTC`
    ),
  ]);

  const powerDaily = powerDailyRaw as {
    header: { fill_value: number };
    properties: { parameter: { PRECTOTCORR: Record<string, number>; T2M: Record<string, number> } };
  };
  const powerClim = powerClimRaw as {
    properties: { parameter: { PRECTOTCORR: Record<string, number>; T2M: Record<string, number> } };
  };
  const era5 = era5Raw as {
    daily: { time: string[]; precipitation_sum: (number | null)[]; temperature_2m_mean: (number | null)[] };
  };

  const fill = powerDaily.header.fill_value;
  const powerRain: Record<string, number> = {};
  const powerTemp: Record<string, number> = {};
  for (const [k, v] of Object.entries(powerDaily.properties.parameter.PRECTOTCORR)) {
    if (typeof v === 'number' && v !== fill && v >= 0) {
      powerRain[`${k.slice(0, 4)}-${k.slice(4, 6)}-${k.slice(6, 8)}`] = v;
    }
  }
  for (const [k, v] of Object.entries(powerDaily.properties.parameter.T2M)) {
    if (typeof v === 'number' && v !== fill && v >= -90) {
      powerTemp[`${k.slice(0, 4)}-${k.slice(4, 6)}-${k.slice(6, 8)}`] = v;
    }
  }

  const era5Rain: Record<string, number> = {};
  const era5Temp: Record<string, number> = {};
  for (let i = 0; i < era5.daily.time.length; i++) {
    const d = era5.daily.time[i];
    const r = era5.daily.precipitation_sum[i];
    const t = era5.daily.temperature_2m_mean[i];
    if (typeof r === 'number' && Number.isFinite(r) && r >= 0) era5Rain[d] = r;
    if (typeof t === 'number' && Number.isFinite(t)) era5Temp[d] = t;
  }

  return {
    meta: station,
    climRain: powerClim.properties.parameter.PRECTOTCORR,
    climTemp: powerClim.properties.parameter.T2M,
    powerRain,
    powerTemp,
    era5Rain,
    era5Temp,
  };
}

interface SampleRow {
  station: string;
  date: string;
  x: number[];
  y: number;
  clim: number;
  pers: number;
}

function trainAndEvaluateSuite(
  trainRows: SampleRow[],
  testRows: SampleRow[],
  featureNames: readonly string[],
  meta: { trainPeriod: string; bufferGap: string; testPeriod: string; seed: number }
): HazardBenchmarkSuite {
  const fNames = [...featureNames];
  const XTrain = trainRows.map((r) => r.x);
  const yTrain = trainRows.map((r) => r.y);
  const XTest = testRows.map((r) => r.x);
  const yTest = testRows.map((r) => r.y);
  const yClimTest = testRows.map((r) => r.clim);
  const yPersTest = testRows.map((r) => r.pers);

  const ridge = trainRidge(XTrain, yTrain, fNames, 1.0);
  const gbdt = trainGBDT(XTrain, yTrain, fNames, {
    nEstimators: 28,
    learningRate: 0.1,
    maxDepth: 4,
    minSamplesLeaf: 15,
  });
  const rf = trainRandomForest(XTrain, yTrain, fNames, {
    nTrees: 24,
    maxDepth: 5,
    minSamplesLeaf: 12,
    seed: meta.seed,
  });

  const artifacts: Record<MlModelFamily, TrainedModelArtifact> = {
    ridge,
    gbdt,
    random_forest: rf,
  };

  // Tune trigger thresholds strictly on the chronological last 25% of training data (zero test leakage)
  const valStart = Math.floor(trainRows.length * 0.75);
  const XVal = XTrain.slice(valStart);
  const yVal = yTrain.slice(valStart);

  const families: MlModelFamily[] = ['ridge', 'gbdt', 'random_forest'];
  const tunedThresholds = {} as Record<MlModelFamily, number>;
  const modelEntries: ModelBenchmarkEntry[] = [];
  const perStation: Record<string, Record<MlModelFamily, EvaluationMetrics>> = {};

  const stationNames = Array.from(new Set(testRows.map((r) => r.station)));
  for (const s of stationNames) {
    perStation[s] = {} as Record<MlModelFamily, EvaluationMetrics>;
  }

  for (const fam of families) {
    const art = artifacts[fam];
    const valPreds = XVal.map((x) => predictWithArtifact(art, x));
    const tunedThr = tuneTriggerThreshold(yVal, valPreds, 0.4);
    tunedThresholds[fam] = tunedThr;

    const testPreds = XTest.map((x) => predictWithArtifact(art, x));
    const fixedMetrics = evaluatePredictions(yTest, testPreds, yClimTest, yPersTest, 0.4, 0.4);
    const tunedMetrics = evaluatePredictions(yTest, testPreds, yClimTest, yPersTest, tunedThr, 0.4);

    modelEntries.push({
      family: fam,
      label: ML_MODEL_LABELS[fam],
      metrics: fixedMetrics,
      tunedMetrics,
      featureImportances: art.featureImportances,
    });

    for (const s of stationNames) {
      const idx = testRows
        .map((r, i) => (r.station === s ? i : -1))
        .filter((i) => i >= 0);
      perStation[s][fam] = evaluatePredictions(
        idx.map((i) => yTest[i]),
        idx.map((i) => testPreds[i]),
        idx.map((i) => yClimTest[i]),
        idx.map((i) => yPersTest[i]),
        tunedThr,
        0.4
      );
    }
  }

  modelEntries.push({
    family: 'climatology',
    label: 'Seasonal Climatology Baseline',
    metrics: evaluatePredictions(yTest, yClimTest, yClimTest, yPersTest, 0.4, 0.4),
  });
  modelEntries.push({
    family: 'persistence',
    label: 'Persistence Baseline',
    metrics: evaluatePredictions(yTest, yPersTest, yClimTest, yPersTest, 0.4, 0.4),
  });

  const mlOnly = modelEntries.filter(
    (m): m is ModelBenchmarkEntry & { family: MlModelFamily } =>
      m.family === 'ridge' || m.family === 'gbdt' || m.family === 'random_forest'
  );
  const bestByRmse = [...mlOnly].sort((a, b) => a.metrics.rmse - b.metrics.rmse)[0].family;
  const bestByF1 = [...mlOnly].sort(
    (a, b) => (b.tunedMetrics?.f1 ?? b.metrics.f1) - (a.tunedMetrics?.f1 ?? a.metrics.f1)
  )[0].family;

  return {
    trainPeriod: meta.trainPeriod,
    bufferGap: meta.bufferGap,
    testPeriod: meta.testPeriod,
    trainSamples: trainRows.length,
    testSamples: testRows.length,
    bestByRmse,
    bestByF1,
    models: modelEntries,
    perStation,
    artifacts,
    tunedThresholds,
  };
}

/**
 * Runs a full live chronological retraining & multi-model benchmark across Rwanda districts.
 */
export async function runLiveMultiModelRetrain(options?: {
  stations?: readonly CalibrationStation[];
  trainedBy?: string;
  activeModel?: MlModelFamily;
}): Promise<MlModelRegistryState> {
  const stations = options?.stations ?? CALIBRATION_STATIONS;
  const now = new Date();
  // End 14 days ago so NASA POWER daily archive is complete
  const endDate = new Date(now.getTime() - 14 * DAY_MS);
  const startDate = new Date(endDate.getTime() - 1460 * DAY_MS); // ~4 full years (multi-season)
  const startIso = startDate.toISOString().slice(0, 10);
  const endIso = endDate.toISOString().slice(0, 10);

  // Strictly chronological split: ~2.5 years train (multiple seasonal cycles), buffer, ~1.4 years test
  const trainEndFloodIso = addDays(startIso, 910);
  const testStartFloodIso = addDays(trainEndFloodIso, 8);
  const trainEndDroughtIso = addDays(startIso, 885);
  const testStartDroughtIso = addDays(trainEndDroughtIso, 32);

  // Fetch stations in batches of 5 to stay polite to upstream APIs
  const archives: StationArchive[] = [];
  for (let i = 0; i < stations.length; i += 5) {
    const batch = stations.slice(i, i + 5);
    const settled = await Promise.all(
      batch.map((st) => fetchStationArchive(st, startIso, endIso))
    );
    archives.push(...settled);
  }

  const floodTrain: SampleRow[] = [];
  const floodTest: SampleRow[] = [];
  const drought30Train: SampleRow[] = [];
  const drought30Test: SampleRow[] = [];
  const drought60Train: SampleRow[] = [];
  const drought60Test: SampleRow[] = [];

  for (const st of archives) {
    const dates = Object.keys(st.powerRain).sort();
    for (const d of dates) {
      // 1. 7-day Flood sample (ERA5 7d rain used as synoptic NWP proxy vs NASA POWER 7d truth)
      const ant7: number[] = [];
      const futPower7: number[] = [];
      const futEra7: number[] = [];
      let okFlood = true;
      for (let k = 6; k >= 0; k--) {
        const v = st.powerRain[addDays(d, -k)];
        if (v === undefined) { okFlood = false; break; }
        ant7.push(v);
      }
      for (let k = 1; k <= 7 && okFlood; k++) {
        const fd = addDays(d, k);
        const vp = st.powerRain[fd];
        const ve = st.era5Rain[fd];
        if (vp === undefined || ve === undefined) { okFlood = false; break; }
        futPower7.push(vp);
        futEra7.push(ve);
      }

      if (okFlood) {
        const climDaily = st.climRain[monthOf(addDays(d, 4))] ?? 3.0;
        const clim7 = climDaily * 7;
        const x = [
          clamp01(Math.max(...futEra7) / 50),
          clamp01(futEra7.reduce((s, v) => s + v, 0) / 100),
          clamp01(ant7.reduce((s, v) => s + v, 0) / 100),
          clamp01(clim7 / 100),
        ];
        const row: SampleRow = {
          station: st.meta.name,
          date: d,
          x,
          y: floodScreenScore(futPower7),
          clim: 0.5 * clamp01((climDaily * 2.5) / 50) + 0.5 * clamp01(clim7 / 100),
          pers: floodScreenScore(ant7),
        };
        if (d <= trainEndFloodIso) floodTrain.push(row);
        else if (d >= testStartFloodIso) floodTest.push(row);
      }

      // 2. 30-day Drought & 60-day Cumulative Drought samples
      const antRain30: number[] = [];
      const antTemp30: number[] = [];
      const futRain30: number[] = [];
      const futTemp30: number[] = [];
      const nwpRain7: number[] = [];
      const nwpTemp7: number[] = [];
      let okDrought = true;

      for (let k = 29; k >= 0; k--) {
        const ad = addDays(d, -k);
        const r = st.powerRain[ad];
        const t = st.powerTemp[ad];
        if (r === undefined || t === undefined) { okDrought = false; break; }
        antRain30.push(r);
        antTemp30.push(t);
      }
      for (let k = 1; k <= 30 && okDrought; k++) {
        const fd = addDays(d, k);
        const r = st.powerRain[fd];
        const t = st.powerTemp[fd];
        if (r === undefined || t === undefined) { okDrought = false; break; }
        futRain30.push(r);
        futTemp30.push(t);
        if (k <= 7) {
          const er = st.era5Rain[fd];
          const et = st.era5Temp[fd];
          if (er === undefined || et === undefined) { okDrought = false; break; }
          nwpRain7.push(er);
          nwpTemp7.push(et);
        }
      }

      if (okDrought) {
        const mAnt = monthOf(d);
        const mFut = monthOf(addDays(d, 15));
        const antNorm30 = (st.climRain[mAnt] ?? 3.0) * 30;
        const futNorm30 = (st.climRain[mFut] ?? 3.0) * 30;
        const nwpNorm7 = (st.climRain[monthOf(addDays(d, 4))] ?? 3.0) * 7;
        const antClimT = st.climTemp[mAnt] ?? 20;
        const futClimT = st.climTemp[mFut] ?? 20;

        const antTempAnom = antTemp30.reduce((s, v) => s + v, 0) / 30 - antClimT;
        const futTempAnom = futTemp30.reduce((s, v) => s + v, 0) / 30 - futClimT;
        const nwpTempAnom = nwpTemp7.reduce((s, v) => s + v, 0) / 7 - futClimT;

        const antDrought = droughtScreenScore(antRain30, antNorm30, antTempAnom);
        const nwpSum7 = nwpRain7.reduce((s, v) => s + v, 0);
        const nwpDeficit7 = nwpNorm7 > 0 ? clamp01((nwpNorm7 - nwpSum7) / nwpNorm7) : 0;
        const thermalStress = clamp01(Math.max(0, antTempAnom, nwpTempAnom) / 3);
        const x30 = [antDrought, nwpDeficit7, thermalStress, futNorm30 / 150];

        const yFut30 = droughtScreenScore(futRain30, futNorm30, futTempAnom);
        const clim30Score = clamp01(0.45 - 0.2 * (futNorm30 / 150));

        const row30: SampleRow = {
          station: st.meta.name,
          date: d,
          x: x30,
          y: yFut30,
          clim: clim30Score,
          pers: antDrought,
        };

        const cumulNorm60 = antNorm30 + futNorm30;
        const cumulRain60 = [...antRain30, ...futRain30];
        const cumulTempAnom60 = (antTempAnom + futTempAnom) / 2;
        const yCumul60 = droughtScreenScore(cumulRain60, cumulNorm60, cumulTempAnom60);
        const x60 = [antDrought, nwpDeficit7, thermalStress, cumulNorm60 / 300];
        const row60: SampleRow = {
          station: st.meta.name,
          date: d,
          x: x60,
          y: yCumul60,
          clim: clim30Score,
          pers: antDrought,
        };

        if (d <= trainEndDroughtIso) {
          drought30Train.push(row30);
          drought60Train.push(row60);
        } else if (d >= testStartDroughtIso) {
          drought30Test.push(row30);
          drought60Test.push(row60);
        }
      }
    }
  }

  // Compute true zero-leakage empirical monthly climatology baselines strictly from training rows
  const applyTrainMonthlyClimatology = (train: SampleRow[], test: SampleRow[]) => {
    const buckets = new Map<string, { sum: number; count: number }>();
    let globalSum = 0;
    for (const r of train) {
      const key = `${r.station}:${r.date.slice(5, 7)}`;
      const entry = buckets.get(key) ?? { sum: 0, count: 0 };
      entry.sum += r.y;
      entry.count += 1;
      buckets.set(key, entry);
      globalSum += r.y;
    }
    const globalMean = train.length > 0 ? globalSum / train.length : 0.25;
    for (const r of test) {
      const entry = buckets.get(`${r.station}:${r.date.slice(5, 7)}`);
      r.clim = entry && entry.count > 0 ? entry.sum / entry.count : globalMean;
    }
  };

  applyTrainMonthlyClimatology(floodTrain, floodTest);
  applyTrainMonthlyClimatology(drought30Train, drought30Test);
  applyTrainMonthlyClimatology(drought60Train, drought60Test);

  const flood7d = trainAndEvaluateSuite(floodTrain, floodTest, FLOOD_7D_FEATURES, {
    trainPeriod: `${startIso} to ${trainEndFloodIso}`,
    bufferGap: `7 days (${addDays(trainEndFloodIso, 1)} to ${addDays(testStartFloodIso, -1)})`,
    testPeriod: `${testStartFloodIso} to ${endIso}`,
    seed: 20260701,
  });

  const drought30dFuture = trainAndEvaluateSuite(drought30Train, drought30Test, DROUGHT_30D_FEATURES, {
    trainPeriod: `${startIso} to ${trainEndDroughtIso}`,
    bufferGap: `31 days (${addDays(trainEndDroughtIso, 1)} to ${addDays(testStartDroughtIso, -1)})`,
    testPeriod: `${testStartDroughtIso} to ${endIso}`,
    seed: 20260702,
  });

  const drought60dCumulative = trainAndEvaluateSuite(drought60Train, drought60Test, DROUGHT_30D_FEATURES, {
    trainPeriod: `${startIso} to ${trainEndDroughtIso}`,
    bufferGap: `31 days (${addDays(trainEndDroughtIso, 1)} to ${addDays(testStartDroughtIso, -1)})`,
    testPeriod: `${testStartDroughtIso} to ${endIso}`,
    seed: 20260703,
  });

  return {
    version: `ISI-ML-v2-${now.toISOString().slice(0, 10)}`,
    activeModel: options?.activeModel ?? flood7d.bestByRmse,
    trainedAt: now.toISOString(),
    trainedBy: options?.trainedBy ?? 'system',
    trainingSource: `Live NASA POWER Daily + 1991–2020 Climatology + Open-Meteo ERA5 (${stations.length} Rwanda districts)`,
    stationsEvaluated: [...stations],
    flood7d,
    drought30dFuture,
    drought60dCumulative,
  };
}
