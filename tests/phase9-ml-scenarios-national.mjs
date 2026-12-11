import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = process.cwd();

registerHooks({
  resolve(specifier, context, nextResolve) {
    const resolveCandidate = (basePath) => {
      const candidates = [
        basePath,
        `${basePath}.ts`,
        `${basePath}.tsx`,
        `${basePath}.json`,
        path.join(basePath, 'index.ts'),
      ];
      for (const candidate of candidates) {
        if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
          return { url: pathToFileURL(candidate).href, shortCircuit: true };
        }
      }
      return null;
    };
    if (specifier.startsWith('@/')) {
      const hit = resolveCandidate(path.join(ROOT, 'src', specifier.slice(2)));
      if (hit) return hit;
    }
    if ((specifier.startsWith('./') || specifier.startsWith('../')) && context.parentURL?.startsWith('file:')) {
      const parentDir = path.dirname(fileURLToPath(context.parentURL));
      const hit = resolveCandidate(path.resolve(parentDir, specifier));
      if (hit) return hit;
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.startsWith('file:') && url.endsWith('.json')) {
      const filePath = fileURLToPath(url);
      if (filePath.startsWith(path.join(ROOT, 'data')) || filePath.startsWith(path.join(ROOT, 'src'))) {
        const raw = fs.readFileSync(filePath, 'utf8');
        return { format: 'module', source: `export default ${raw};`, shortCircuit: true };
      }
    }
    return nextLoad(url, context);
  },
});

const {
  createSeededRng,
  trainRidge,
  trainGBDT,
  trainRandomForest,
  predictWithArtifact,
  evaluatePredictions,
  tuneTriggerThreshold,
} = await import('@/lib/ml/models');
const { evaluateClimateScenario, SCENARIO_PRESETS } = await import('@/lib/data/scenario-analysis');
const { getMapLayerById } = await import('@/lib/data/map-layers');

test('ML Engine: Ridge, GBDT, and Random Forest train deterministically and achieve strong held-out accuracy', () => {
  const rng = createSeededRng(42);
  const featureNames = ['f1', 'f2', 'f3', 'f4'];
  const X = [];
  const y = [];

  for (let i = 0; i < 400; i++) {
    const f1 = rng();
    const f2 = rng();
    const f3 = rng();
    const f4 = rng();
    const target = Math.min(1, Math.max(0, 0.1 + 0.45 * f1 + 0.35 * f2 + 0.15 * f1 * f2 - 0.1 * f4));
    X.push([f1, f2, f3, f4]);
    y.push(target);
  }

  const XTrain = X.slice(0, 300);
  const yTrain = y.slice(0, 300);
  const XTest = X.slice(300);
  const yTest = y.slice(300);
  const yClim = yTest.map(() => 0.45);
  const yPers = yTest.map((_, i) => yTest[Math.max(0, i - 1)]);

  const ridge = trainRidge(XTrain, yTrain, featureNames, 1.0);
  const gbdt = trainGBDT(XTrain, yTrain, featureNames, { nEstimators: 24, learningRate: 0.12, maxDepth: 3, minSamplesLeaf: 8 });
  const rf1 = trainRandomForest(XTrain, yTrain, featureNames, { nTrees: 16, maxDepth: 4, minSamplesLeaf: 8, seed: 99 });
  const rf2 = trainRandomForest(XTrain, yTrain, featureNames, { nTrees: 16, maxDepth: 4, minSamplesLeaf: 8, seed: 99 });

  // Deterministic reproducibility
  assert.deepEqual(rf1.trees, rf2.trees);

  for (const model of [ridge, gbdt, rf1]) {
    const preds = XTest.map((row) => predictWithArtifact(model, row));
    for (const p of preds) {
      assert.ok(p >= 0 && p <= 1, `${model.family} prediction out of [0,1] bounds`);
    }
    const m = evaluatePredictions(yTest, preds, yClim, yPers, 0.4, 0.4);
    assert.ok(m.rmse < 0.12, `${model.family} RMSE too high: ${m.rmse}`);
    assert.ok(m.pearsonR > 0.85, `${model.family} Pearson r too low: ${m.pearsonR}`);
    assert.ok(m.skillScoreVsClimatology > 0.6, `${model.family} skill too low`);

    const impSum = Object.values(model.featureImportances).reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(impSum - 1) < 0.02, `${model.family} importances must sum to ~1`);

    const thr = tuneTriggerThreshold(yTrain, XTrain.map((r) => predictWithArtifact(model, r)), 0.4);
    assert.ok(thr >= 0.22 && thr <= 0.58);
  }
});

test('Bundled 10-district ML Benchmark Artifact: contains all 3 models, 2 baselines, and 10 Rwanda stations', () => {
  const raw = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/lib/data/ml-benchmark-summary.json'), 'utf8'));
  assert.equal(raw.stationsEvaluated.length, 10);
  assert.ok(['ridge', 'gbdt', 'random_forest'].includes(raw.activeModel));

  for (const key of ['flood7d', 'drought30dFuture', 'drought60dCumulative']) {
    const suite = raw[key];
    assert.ok(suite.trainSamples > 5000, `${key} should have >5000 training samples`);
    assert.ok(suite.testSamples > 3000, `${key} should have >3000 test samples`);
    const families = suite.models.map((m) => m.family);
    for (const expected of ['ridge', 'gbdt', 'random_forest', 'climatology', 'persistence']) {
      assert.ok(families.includes(expected), `${key} missing ${expected}`);
    }
  }
});

test('Scenario Analysis Engine: baseline is identity and wet/dry presets shift flood & drought risk in expected directions', () => {
  const base = {
    district: 'Rubavu',
    province: 'Western Province',
    peakDailyRainMm: 20,
    rain7dMm: 45,
    rain30dMm: 100,
    normal30dMm: 120,
    tempAnomalyC: 0.5,
  };

  const neutral = evaluateClimateScenario(base, SCENARIO_PRESETS[0].params);
  assert.equal(neutral.currentFlood.deltaPoints, 0);
  assert.equal(neutral.currentDrought.deltaPoints, 0);
  assert.equal(neutral.predictedFlood7d.deltaPoints, 0);

  const elNino = evaluateClimateScenario(base, SCENARIO_PRESETS[1].params);
  assert.ok(elNino.currentFlood.deltaPoints > 15, 'El Niño wet scenario must raise flood risk');
  assert.ok(elNino.predictedFlood7d.deltaPoints > 10, 'El Niño wet scenario must raise 7d flood prediction');

  const drought = evaluateClimateScenario(base, SCENARIO_PRESETS[2].params);
  assert.ok(drought.currentDrought.deltaPoints > 20, 'Severe drought scenario must raise drought risk');
  assert.ok(drought.predictedDrought30d.deltaPoints > 10, 'Severe drought scenario must raise 30d drought prediction');
  assert.ok(drought.policyRecommendations.length > 0);
});

test('Phase 9 Security & Map Layers: RBAC guards on new routes and national risk choropleths registered', () => {
  const modelsRoute = fs.readFileSync(path.join(ROOT, 'src/app/api/models/route.ts'), 'utf8');
  const adminModelsRoute = fs.readFileSync(path.join(ROOT, 'src/app/api/admin/models/route.ts'), 'utf8');
  const nationalRoute = fs.readFileSync(path.join(ROOT, 'src/app/api/assessments/national/route.ts'), 'utf8');

  assert.match(modelsRoute, /authorize\(request, \['analyst', 'admin'\]\)/);
  assert.match(adminModelsRoute, /authorize\(request, \['admin'\]\)/);
  assert.match(nationalRoute, /authorize\(request, \['analyst', 'admin'\]\)/);

  const floodLayer = getMapLayerById('national-flood-risk');
  const droughtLayer = getMapLayerById('national-drought-risk');
  assert.ok(floodLayer && droughtLayer);
  assert.equal(floodLayer.category, 'current_conditions');
  assert.equal(droughtLayer.category, 'current_conditions');
});
