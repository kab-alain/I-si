#!/usr/bin/env node
/**
 * Trains and benchmarks Ridge Regression, Gradient Boosted Decision Trees (GBDT),
 * and Random Forest across 10 Rwanda districts (2 per province) using live
 * NASA POWER + Open-Meteo ERA5 archives on strictly chronological zero-leakage splits.
 *
 * Writes the bundled default artifact to src/lib/data/ml-benchmark-summary.json.
 */
import fs from 'node:fs';
import path from 'node:path';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

registerHooks({
  resolve(specifier, context, nextResolve) {
    if ((specifier.startsWith('./') || specifier.startsWith('../')) && context.parentURL?.startsWith('file:')) {
      const parentDir = path.dirname(fileURLToPath(context.parentURL));
      const candidate = path.resolve(parentDir, `${specifier}.ts`);
      if (fs.existsSync(candidate)) {
        return { url: pathToFileURL(candidate).href, shortCircuit: true };
      }
    }
    return nextResolve(specifier, context);
  },
});

const { runLiveMultiModelRetrain } = await import('../src/lib/ml/retrain-pipeline.ts');

console.log('Running live 10-district multi-model chronological training & evaluation...');
const state = await runLiveMultiModelRetrain({ trainedBy: 'cli-benchmark' });

const outPath = path.resolve('src/lib/data/ml-benchmark-summary.json');
fs.writeFileSync(outPath, JSON.stringify(state, null, 2));

console.log('Saved ML benchmark artifact to', outPath);
console.log('Active best model:', state.activeModel);
for (const [name, suite] of [
  ['Flood 7d', state.flood7d],
  ['Drought 30d Future', state.drought30dFuture],
  ['Drought 60d Cumulative', state.drought60dCumulative],
]) {
  console.log(`\n=== ${name} (train=${suite.trainSamples}, test=${suite.testSamples}) ===`);
  for (const m of suite.models) {
    const t = m.tunedMetrics ?? m.metrics;
    console.log(
      `  ${m.label.padEnd(32)} RMSE=${m.metrics.rmse}  R=${m.metrics.pearsonR}  SkillClim=${m.metrics.skillScoreVsClimatology}  F1@0.4=${m.metrics.f1}  TunedF1=${t.f1} (thr=${t.triggerThreshold})`
    );
  }
}
