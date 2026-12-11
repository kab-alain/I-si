/**
 * PostgreSQL Model Registry for ISI Climate Risk ML Models (`system_settings` key: `ml_model_registry`).
 *
 * Persists the trained Ridge, GBDT, and Random Forest artifacts, active model selection,
 * validation-tuned thresholds, feature importances, and benchmark metrics.
 * Falls back cleanly to the bundled pre-evaluated 10-district artifact when no live
 * retraining has been persisted yet.
 */

import { query } from './postgres';
import bundledBenchmark from '../data/ml-benchmark-summary.json';
import {
  predictWithArtifact,
  type MlModelFamily,
  type TrainedModelArtifact,
} from '../ml/models';
import type { HazardBenchmarkSuite, MlModelRegistryState } from '../ml/retrain-pipeline';

const REGISTRY_KEY = 'ml_model_registry';

export function getBundledMlRegistry(): MlModelRegistryState {
  return bundledBenchmark as unknown as MlModelRegistryState;
}

export async function getMlModelRegistry(): Promise<MlModelRegistryState> {
  try {
    const res = await query(
      `SELECT value FROM system_settings WHERE setting_key = $1`,
      [REGISTRY_KEY]
    );
    if (res.rows.length === 0) return getBundledMlRegistry();
    const raw = res.rows[0].value;
    const parsed = (typeof raw === 'string' ? JSON.parse(raw) : raw) as MlModelRegistryState;
    if (!parsed || !parsed.flood7d || !parsed.drought30dFuture) {
      return getBundledMlRegistry();
    }
    return parsed;
  } catch {
    return getBundledMlRegistry();
  }
}

export async function saveMlModelRegistry(
  state: MlModelRegistryState,
  adminUser: { id: string; email: string }
): Promise<MlModelRegistryState> {
  await query(
    `INSERT INTO system_settings (setting_key, value, updated_by, updated_by_email, updated_at)
     VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP)
     ON CONFLICT (setting_key) DO UPDATE SET
       value = EXCLUDED.value,
       updated_by = EXCLUDED.updated_by,
       updated_by_email = EXCLUDED.updated_by_email,
       updated_at = CURRENT_TIMESTAMP`,
    [REGISTRY_KEY, JSON.stringify(state), adminUser.id, adminUser.email]
  );
  return state;
}

export async function setActiveMlModel(
  family: MlModelFamily,
  adminUser: { id: string; email: string }
): Promise<MlModelRegistryState> {
  const current = await getMlModelRegistry();
  const next: MlModelRegistryState = {
    ...current,
    activeModel: family,
  };
  return saveMlModelRegistry(next, adminUser);
}

/**
 * Strips heavy serialized decision tree nodes for lightweight API/UI dashboard responses
 * while retaining full benchmark metrics, feature importances, tuned thresholds, and per-station breakdowns.
 */
export function toPublicMlRegistrySummary(state: MlModelRegistryState) {
  const summarizeSuite = (suite: HazardBenchmarkSuite) => ({
    trainPeriod: suite.trainPeriod,
    bufferGap: suite.bufferGap,
    testPeriod: suite.testPeriod,
    trainSamples: suite.trainSamples,
    testSamples: suite.testSamples,
    bestByRmse: suite.bestByRmse,
    bestByF1: suite.bestByF1,
    models: suite.models,
    perStation: suite.perStation,
    tunedThresholds: suite.tunedThresholds,
  });

  return {
    version: state.version,
    activeModel: state.activeModel,
    trainedAt: state.trainedAt,
    trainedBy: state.trainedBy,
    trainingSource: state.trainingSource,
    stationsEvaluated: state.stationsEvaluated,
    flood7d: summarizeSuite(state.flood7d),
    drought30dFuture: summarizeSuite(state.drought30dFuture),
    drought60dCumulative: summarizeSuite(state.drought60dCumulative),
  };
}

/**
 * Runs inference for a given hazard suite using a chosen (or active) model artifact.
 */
export function runSuiteModelInference(
  state: MlModelRegistryState,
  hazard: 'flood7d' | 'drought30dFuture' | 'drought60dCumulative',
  features: number[],
  family?: MlModelFamily
): { score: number; modelFamily: MlModelFamily; tunedThreshold: number } {
  const fam = family ?? state.activeModel;
  const suite = state[hazard];
  const artifact: TrainedModelArtifact | undefined = suite.artifacts?.[fam];
  if (!artifact) {
    return { score: 0, modelFamily: fam, tunedThreshold: 0.4 };
  }
  return {
    score: Math.round(predictWithArtifact(artifact, features) * 1000) / 1000,
    modelFamily: fam,
    tunedThreshold: suite.tunedThresholds?.[fam] ?? 0.4,
  };
}
