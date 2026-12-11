/**
 * Pure TypeScript Machine Learning Engine for ISI Climate Risk Prediction (Module 3).
 *
 * Implements three genuine, deterministic regression models with zero external ML binaries
 * and strictly deterministic seeded sampling (no unseeded PRNG calls):
 *   1. Ridge Linear Regression (L2-regularized normal equations)
 *   2. Gradient Boosted Decision Trees (GBDT — sequential residual regression trees)
 *   3. Random Forest Regressor (bagged regression trees with feature subsampling)
 *
 * Supports training, inference, normalized feature importances, validation-split
 * trigger threshold optimization, and side-by-side comparison against Climatology
 * and Persistence baselines.
 */

export type MlModelFamily = 'ridge' | 'gbdt' | 'random_forest';

export const ML_MODEL_LABELS: Record<MlModelFamily, string> = {
  ridge: 'Ridge Regression (L2)',
  gbdt: 'Gradient Boosted Trees (GBDT)',
  random_forest: 'Random Forest Ensemble',
};

export interface RidgeArtifact {
  family: 'ridge';
  intercept: number;
  weights: number[];
  lambda: number;
  featureNames: string[];
  featureImportances: Record<string, number>;
}

export type RegressionTreeNode =
  | { v: number }
  | { f: number; t: number; l: RegressionTreeNode; r: RegressionTreeNode };

export interface GbdtArtifact {
  family: 'gbdt';
  baseValue: number;
  learningRate: number;
  trees: RegressionTreeNode[];
  featureNames: string[];
  featureImportances: Record<string, number>;
}

export interface RandomForestArtifact {
  family: 'random_forest';
  trees: RegressionTreeNode[];
  featureNames: string[];
  featureImportances: Record<string, number>;
}

export type TrainedModelArtifact = RidgeArtifact | GbdtArtifact | RandomForestArtifact;

export interface EvaluationMetrics {
  n: number;
  mae: number;
  rmse: number;
  bias: number;
  pearsonR: number;
  skillScoreVsClimatology: number;
  skillScoreVsPersistence: number;
  triggerThreshold: number;
  observedEventRate: number;
  precision: number;
  recall: number;
  f1: number;
  csi: number;
}

export interface ModelBenchmarkEntry {
  family: MlModelFamily | 'climatology' | 'persistence';
  label: string;
  metrics: EvaluationMetrics;
  tunedMetrics?: EvaluationMetrics;
  featureImportances?: Record<string, number>;
}

export const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

/**
 * Deterministic Mulberry32 PRNG — guarantees reproducible bootstrap sampling.
 */
export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

function normalizeImportances(
  featureNames: string[],
  raw: number[]
): Record<string, number> {
  const total = raw.reduce((s, v) => s + Math.max(0, v), 0);
  const out: Record<string, number> = {};
  for (let i = 0; i < featureNames.length; i++) {
    out[featureNames[i]] =
      total > 0 ? round4(Math.max(0, raw[i]) / total) : round4(1 / Math.max(1, featureNames.length));
  }
  return out;
}

/**
 * Solve linear system A * x = b via Gauss-Jordan elimination with partial pivoting.
 */
function solveLinearSystem(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxAbs = Math.abs(M[col][col]);
    for (let r = col + 1; r < n; r++) {
      const val = Math.abs(M[r][col]);
      if (val > maxAbs) {
        maxAbs = val;
        pivotRow = r;
      }
    }
    if (maxAbs < 1e-12) continue;
    if (pivotRow !== col) {
      const tmp = M[col];
      M[col] = M[pivotRow];
      M[pivotRow] = tmp;
    }

    const pivot = M[col][col];
    for (let j = col; j <= n; j++) M[col][j] /= pivot;

    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = M[r][col];
      if (factor === 0) continue;
      for (let j = col; j <= n; j++) {
        M[r][j] -= factor * M[col][j];
      }
    }
  }

  return M.map((row) => (Number.isFinite(row[n]) ? row[n] : 0));
}

/**
 * 1. Ridge Linear Regression (L2-regularized closed-form normal equations; intercept unpenalized).
 */
export function trainRidge(
  X: number[][],
  y: number[],
  featureNames: string[],
  lambda = 1.0
): RidgeArtifact {
  const n = X.length;
  const d = featureNames.length;
  if (n === 0 || d === 0) {
    return {
      family: 'ridge',
      intercept: 0,
      weights: Array(d).fill(0),
      lambda,
      featureNames,
      featureImportances: normalizeImportances(featureNames, Array(d).fill(1)),
    };
  }

  const p = d + 1; // index 0 = intercept
  const XtX: number[][] = Array.from({ length: p }, () => Array(p).fill(0));
  const Xty: number[] = Array(p).fill(0);

  for (let i = 0; i < n; i++) {
    const row = [1, ...X[i]];
    const yi = y[i];
    for (let a = 0; a < p; a++) {
      Xty[a] += row[a] * yi;
      for (let b = a; b < p; b++) {
        XtX[a][b] += row[a] * row[b];
      }
    }
  }
  for (let a = 0; a < p; a++) {
    for (let b = 0; b < a; b++) {
      XtX[a][b] = XtX[b][a];
    }
    if (a > 0) XtX[a][a] += lambda;
  }

  const coef = solveLinearSystem(XtX, Xty);
  const intercept = round4(coef[0]);
  const weights = coef.slice(1).map(round4);

  // Standardized feature importance = |w_j| * std(X_j)
  const rawImp = Array(d).fill(0);
  for (let j = 0; j < d; j++) {
    let mean = 0;
    for (let i = 0; i < n; i++) mean += X[i][j];
    mean /= n;
    let variance = 0;
    for (let i = 0; i < n; i++) variance += (X[i][j] - mean) ** 2;
    const std = Math.sqrt(variance / n);
    rawImp[j] = Math.abs(weights[j]) * (std > 1e-8 ? std : 1);
  }

  return {
    family: 'ridge',
    intercept,
    weights,
    lambda,
    featureNames,
    featureImportances: normalizeImportances(featureNames, rawImp),
  };
}

export function predictRidge(model: RidgeArtifact, features: number[]): number {
  let sum = model.intercept;
  for (let i = 0; i < model.weights.length; i++) {
    sum += model.weights[i] * (features[i] ?? 0);
  }
  return clamp01(sum);
}

/**
 * Internal CART Regression Tree builder (MSE split criterion, quantile candidate thresholds).
 */
function buildRegressionTree(
  X: number[][],
  y: number[],
  indices: number[],
  depth: number,
  maxDepth: number,
  minSamplesLeaf: number,
  featureSubset: number[] | null,
  importanceAccum: number[],
  rng?: () => number,
  maxFeatures?: number
): RegressionTreeNode {
  const n = indices.length;
  let sum = 0;
  for (let i = 0; i < n; i++) sum += y[indices[i]];
  const mean = n > 0 ? sum / n : 0;

  if (depth >= maxDepth || n < minSamplesLeaf * 2) {
    return { v: round4(mean) };
  }

  let totalVar = 0;
  for (let i = 0; i < n; i++) {
    const diff = y[indices[i]] - mean;
    totalVar += diff * diff;
  }
  if (totalVar < 1e-9) {
    return { v: round4(mean) };
  }

  const d = X[0].length;
  let candidateFeatures: number[];
  if (featureSubset) {
    candidateFeatures = featureSubset;
  } else if (rng && maxFeatures && maxFeatures < d) {
    const pool = Array.from({ length: d }, (_, idx) => idx);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = pool[i];
      pool[i] = pool[j];
      pool[j] = tmp;
    }
    candidateFeatures = pool.slice(0, maxFeatures);
  } else {
    candidateFeatures = Array.from({ length: d }, (_, idx) => idx);
  }

  let bestGain = 0;
  let bestFeature = -1;
  let bestThreshold = 0;

  for (const f of candidateFeatures) {
    // Collect sorted values for quantile split candidates (up to 16 thresholds)
    const vals = new Array<number>(n);
    for (let i = 0; i < n; i++) vals[i] = X[indices[i]][f];
    vals.sort((a, b) => a - b);

    const minV = vals[0];
    const maxV = vals[n - 1];
    if (maxV - minV < 1e-9) continue;

    const bins = Math.min(16, Math.max(4, Math.floor(n / minSamplesLeaf)));
    const seen = new Set<number>();
    for (let b = 1; b < bins; b++) {
      const qIdx = Math.floor((b * n) / bins);
      const thr = vals[qIdx];
      if (seen.has(thr)) continue;
      seen.add(thr);

      let lCount = 0;
      let lSum = 0;
      for (let i = 0; i < n; i++) {
        const idx = indices[i];
        if (X[idx][f] <= thr) {
          lCount++;
          lSum += y[idx];
        }
      }
      const rCount = n - lCount;
      if (lCount < minSamplesLeaf || rCount < minSamplesLeaf) continue;

      const rSum = sum - lSum;
      // Variance reduction gain = (lSum^2 / lCount + rSum^2 / rCount) - sum^2 / n
      const gain = (lSum * lSum) / lCount + (rSum * rSum) / rCount - (sum * sum) / n;
      if (gain > bestGain) {
        bestGain = gain;
        bestFeature = f;
        bestThreshold = thr;
      }
    }
  }

  if (bestFeature === -1 || bestGain <= 1e-9) {
    return { v: round4(mean) };
  }

  importanceAccum[bestFeature] += bestGain;

  const leftIdx: number[] = [];
  const rightIdx: number[] = [];
  for (let i = 0; i < n; i++) {
    const idx = indices[i];
    if (X[idx][bestFeature] <= bestThreshold) leftIdx.push(idx);
    else rightIdx.push(idx);
  }

  return {
    f: bestFeature,
    t: round4(bestThreshold),
    l: buildRegressionTree(
      X,
      y,
      leftIdx,
      depth + 1,
      maxDepth,
      minSamplesLeaf,
      featureSubset,
      importanceAccum,
      rng,
      maxFeatures
    ),
    r: buildRegressionTree(
      X,
      y,
      rightIdx,
      depth + 1,
      maxDepth,
      minSamplesLeaf,
      featureSubset,
      importanceAccum,
      rng,
      maxFeatures
    ),
  };
}

export function predictTree(node: RegressionTreeNode, features: number[]): number {
  let curr: RegressionTreeNode = node;
  while (!('v' in curr)) {
    curr = (features[curr.f] ?? 0) <= curr.t ? curr.l : curr.r;
  }
  return curr.v;
}

/**
 * 2. Gradient Boosted Decision Trees (GBDT) Regressor.
 */
export function trainGBDT(
  X: number[][],
  y: number[],
  featureNames: string[],
  options?: { nEstimators?: number; learningRate?: number; maxDepth?: number; minSamplesLeaf?: number }
): GbdtArtifact {
  const n = X.length;
  const d = featureNames.length;
  const nEstimators = options?.nEstimators ?? 24;
  const learningRate = options?.learningRate ?? 0.12;
  const maxDepth = options?.maxDepth ?? 3;
  const minSamplesLeaf = options?.minSamplesLeaf ?? Math.max(8, Math.floor(n * 0.015));

  if (n === 0 || d === 0) {
    return {
      family: 'gbdt',
      baseValue: 0,
      learningRate,
      trees: [],
      featureNames,
      featureImportances: normalizeImportances(featureNames, Array(d).fill(1)),
    };
  }

  const baseValue = round4(y.reduce((s, v) => s + v, 0) / n);
  const preds = new Array<number>(n).fill(baseValue);
  const allIndices = Array.from({ length: n }, (_, i) => i);
  const importanceAccum = new Array<number>(d).fill(0);
  const trees: RegressionTreeNode[] = [];

  for (let m = 0; m < nEstimators; m++) {
    const residuals = new Array<number>(n);
    for (let i = 0; i < n; i++) residuals[i] = y[i] - preds[i];

    const tree = buildRegressionTree(
      X,
      residuals,
      allIndices,
      0,
      maxDepth,
      minSamplesLeaf,
      null,
      importanceAccum
    );
    trees.push(tree);

    for (let i = 0; i < n; i++) {
      preds[i] += learningRate * predictTree(tree, X[i]);
    }
  }

  return {
    family: 'gbdt',
    baseValue,
    learningRate,
    trees,
    featureNames,
    featureImportances: normalizeImportances(featureNames, importanceAccum),
  };
}

export function predictGBDT(model: GbdtArtifact, features: number[]): number {
  let pred = model.baseValue;
  for (let i = 0; i < model.trees.length; i++) {
    pred += model.learningRate * predictTree(model.trees[i], features);
  }
  return clamp01(pred);
}

/**
 * 3. Random Forest Regressor (deterministic bootstrap bagging + feature subsampling).
 */
export function trainRandomForest(
  X: number[][],
  y: number[],
  featureNames: string[],
  options?: { nTrees?: number; maxDepth?: number; minSamplesLeaf?: number; seed?: number }
): RandomForestArtifact {
  const n = X.length;
  const d = featureNames.length;
  const nTrees = options?.nTrees ?? 20;
  const maxDepth = options?.maxDepth ?? 4;
  const minSamplesLeaf = options?.minSamplesLeaf ?? Math.max(8, Math.floor(n * 0.012));
  const seed = options?.seed ?? 20260401;

  if (n === 0 || d === 0) {
    return {
      family: 'random_forest',
      trees: [],
      featureNames,
      featureImportances: normalizeImportances(featureNames, Array(d).fill(1)),
    };
  }

  const rng = createSeededRng(seed);
  const maxFeatures = Math.max(2, Math.ceil(Math.sqrt(d)));
  const importanceAccum = new Array<number>(d).fill(0);
  const trees: RegressionTreeNode[] = [];

  for (let t = 0; t < nTrees; t++) {
    const bootIndices = new Array<number>(n);
    for (let i = 0; i < n; i++) {
      bootIndices[i] = Math.floor(rng() * n);
    }
    const tree = buildRegressionTree(
      X,
      y,
      bootIndices,
      0,
      maxDepth,
      minSamplesLeaf,
      null,
      importanceAccum,
      rng,
      maxFeatures
    );
    trees.push(tree);
  }

  return {
    family: 'random_forest',
    trees,
    featureNames,
    featureImportances: normalizeImportances(featureNames, importanceAccum),
  };
}

export function predictRandomForest(model: RandomForestArtifact, features: number[]): number {
  if (model.trees.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < model.trees.length; i++) {
    sum += predictTree(model.trees[i], features);
  }
  return clamp01(sum / model.trees.length);
}

/**
 * Unified inference dispatcher for any trained model artifact.
 */
export function predictWithArtifact(model: TrainedModelArtifact, features: number[]): number {
  switch (model.family) {
    case 'ridge':
      return predictRidge(model, features);
    case 'gbdt':
      return predictGBDT(model, features);
    case 'random_forest':
      return predictRandomForest(model, features);
  }
}

/**
 * Compute regression + binary event-trigger metrics against Climatology and Persistence baselines.
 */
export function evaluatePredictions(
  yTrue: number[],
  yPred: number[],
  yClim: number[],
  yPers: number[],
  triggerThreshold = 0.4,
  eventThreshold = 0.4
): EvaluationMetrics {
  const n = yTrue.length;
  if (n === 0) {
    return {
      n: 0,
      mae: 0,
      rmse: 0,
      bias: 0,
      pearsonR: 0,
      skillScoreVsClimatology: 0,
      skillScoreVsPersistence: 0,
      triggerThreshold,
      observedEventRate: 0,
      precision: 0,
      recall: 0,
      f1: 0,
      csi: 0,
    };
  }

  let mae = 0;
  let mse = 0;
  let mseC = 0;
  let mseP = 0;
  let bias = 0;
  let sumT = 0;
  let sumP = 0;

  for (let i = 0; i < n; i++) {
    const err = yPred[i] - yTrue[i];
    mae += Math.abs(err);
    mse += err * err;
    bias += err;
    mseC += (yClim[i] - yTrue[i]) ** 2;
    mseP += (yPers[i] - yTrue[i]) ** 2;
    sumT += yTrue[i];
    sumP += yPred[i];
  }

  const meanT = sumT / n;
  const meanP = sumP / n;
  let cov = 0;
  let varT = 0;
  let varP = 0;
  let tp = 0;
  let fp = 0;
  let fn = 0;

  for (let i = 0; i < n; i++) {
    cov += (yTrue[i] - meanT) * (yPred[i] - meanP);
    varT += (yTrue[i] - meanT) ** 2;
    varP += (yPred[i] - meanP) ** 2;
    const actual = yTrue[i] >= eventThreshold;
    const predicted = yPred[i] >= triggerThreshold;
    if (actual && predicted) tp++;
    else if (!actual && predicted) fp++;
    else if (actual && !predicted) fn++;
  }

  const r = varT > 0 && varP > 0 ? cov / Math.sqrt(varT * varP) : 0;
  const prec = tp + fp > 0 ? tp / (tp + fp) : 0;
  const rec = tp + fn > 0 ? tp / (tp + fn) : 0;
  const f1 = prec + rec > 0 ? (2 * prec * rec) / (prec + rec) : 0;
  const csi = tp + fp + fn > 0 ? tp / (tp + fp + fn) : 0;

  return {
    n,
    mae: round4(mae / n),
    rmse: round4(Math.sqrt(mse / n)),
    bias: round4(bias / n),
    pearsonR: round4(r),
    skillScoreVsClimatology: mseC > 0 ? round4(1 - mse / mseC) : 0,
    skillScoreVsPersistence: mseP > 0 ? round4(1 - mse / mseP) : 0,
    triggerThreshold: Math.round(triggerThreshold * 100) / 100,
    observedEventRate: round4((tp + fn) / n),
    precision: Math.round(prec * 1000) / 1000,
    recall: Math.round(rec * 1000) / 1000,
    f1: Math.round(f1 * 1000) / 1000,
    csi: Math.round(csi * 1000) / 1000,
  };
}

/**
 * Tunes the binary trigger threshold strictly on the training/validation split to maximize F1
 * without leaking any test-period observations.
 */
export function tuneTriggerThreshold(
  yTrueVal: number[],
  yPredVal: number[],
  eventThreshold = 0.4
): number {
  let bestThreshold = eventThreshold;
  let bestF1 = -1;

  for (let step = 22; step <= 58; step += 2) {
    const thr = step / 100;
    let tp = 0;
    let fp = 0;
    let fn = 0;
    for (let i = 0; i < yTrueVal.length; i++) {
      const actual = yTrueVal[i] >= eventThreshold;
      const predicted = yPredVal[i] >= thr;
      if (actual && predicted) tp++;
      else if (!actual && predicted) fp++;
      else if (actual && !predicted) fn++;
    }
    const prec = tp + fp > 0 ? tp / (tp + fp) : 0;
    const rec = tp + fn > 0 ? tp / (tp + fn) : 0;
    const f1 = prec + rec > 0 ? (2 * prec * rec) / (prec + rec) : 0;
    if (f1 > bestF1) {
      bestF1 = f1;
      bestThreshold = thr;
    }
  }

  return bestThreshold;
}
