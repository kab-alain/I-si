'use client';

import { useCallback, useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Brain,
  RefreshCw,
  CheckCircle2,
  Loader2,
  BarChart3,
  Award,
  Sparkles,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { ML_MODEL_LABELS, type EvaluationMetrics, type MlModelFamily, type ModelBenchmarkEntry } from '@/lib/ml/models';
import toast from 'react-hot-toast';

interface PublicHazardSuite {
  trainPeriod: string;
  bufferGap: string;
  testPeriod: string;
  trainSamples: number;
  testSamples: number;
  bestByRmse: MlModelFamily;
  bestByF1: MlModelFamily;
  models: ModelBenchmarkEntry[];
  perStation: Record<string, Record<MlModelFamily, EvaluationMetrics>>;
  tunedThresholds: Record<MlModelFamily, number>;
}

interface PublicMlRegistry {
  version: string;
  activeModel: MlModelFamily;
  trainedAt: string;
  trainedBy: string;
  trainingSource: string;
  stationsEvaluated: Array<{ id: string; name: string; province: string }>;
  flood7d: PublicHazardSuite;
  drought30dFuture: PublicHazardSuite;
  drought60dCumulative: PublicHazardSuite;
}

const FEATURE_LABELS: Record<string, string> = {
  forecastPeakDailyNorm: '7d Forecast Peak Rain',
  forecastTotal7dNorm: '7d Forecast Total Rain',
  antecedent7dNorm: 'Antecedent 7d Rain',
  climatology7dNorm: '7d Seasonal Climatology',
  antecedentDrought30: 'Antecedent 30d Drought',
  nwpDeficit7d: '7d Forecast Rain Deficit',
  thermalStress: 'Thermal Anomaly Stress',
  targetClim30Norm: 'Target 30d Climatology',
};

export function ModelPerformancePanel({
  canManage = false,
  refreshSignal = 0,
}: {
  canManage?: boolean;
  refreshSignal?: number;
}) {
  const [registry, setRegistry] = useState<PublicMlRegistry | null>(null);
  const [loading, setLoading] = useState(true);
  const [hazard, setHazard] = useState<'flood7d' | 'drought30dFuture' | 'drought60dCumulative'>('flood7d');
  const [inspectFamily, setInspectFamily] = useState<MlModelFamily>('ridge');
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const loadRegistry = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/models', { cache: 'no-store' });
      const data = await res.json();
      if (res.ok && data.registry) {
        setRegistry(data.registry);
        setInspectFamily(data.registry.activeModel);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRegistry();
  }, [loadRegistry, refreshSignal]);

  const handleSetActive = async (family: MlModelFamily) => {
    setBusyAction(`activate:${family}`);
    try {
      const res = await fetch('/api/admin/models', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'set_active', modelFamily: family }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to switch model');
      setRegistry(data.registry);
      setInspectFamily(family);
      toast.success(data.message);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to switch model');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRetrain = async () => {
    setBusyAction('retrain');
    try {
      toast('Retraining Ridge, GBDT & Random Forest across 10 Rwanda districts…');
      const res = await fetch('/api/admin/models', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'retrain' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Retraining failed');
      setRegistry(data.registry);
      toast.success(data.message);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Retraining failed');
    } finally {
      setBusyAction(null);
    }
  };

  if (loading || !registry) {
    return (
      <Card>
        <CardContent className="pt-6 space-y-3">
          <div className="h-8 bg-muted rounded w-1/3 animate-pulse" />
          <div className="h-48 bg-muted rounded animate-pulse" />
        </CardContent>
      </Card>
    );
  }

  const suite = registry[hazard];
  const chartData = suite.models.map((m) => ({
    model:
      m.family === 'ridge'
        ? 'Ridge'
        : m.family === 'gbdt'
          ? 'GBDT'
          : m.family === 'random_forest'
            ? 'Random Forest'
            : m.family === 'climatology'
              ? 'Climatology'
              : 'Persistence',
    RMSE: Math.round(m.metrics.rmse * 1000) / 1000,
    'Pearson r': Math.round(Math.max(0, m.metrics.pearsonR) * 1000) / 1000,
    'Tuned F1': m.tunedMetrics?.f1 ?? m.metrics.f1,
  }));

  const inspectedEntry = suite.models.find((m) => m.family === inspectFamily);
  const importanceRows = Object.entries(inspectedEntry?.featureImportances ?? {})
    .map(([k, v]) => ({
      feature: FEATURE_LABELS[k] ?? k,
      importancePct: Math.round(v * 1000) / 10,
    }))
    .sort((a, b) => b.importancePct - a.importancePct);

  const stationEntries = Object.entries(suite.perStation ?? {});

  return (
    <div className="space-y-6">
      {/* Active Model & Calibration Header */}
      <Card className="shadow-sm">
        <CardHeader>
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Brain className="h-5 w-5 text-indigo-500" />
                AI / ML Model Performance &amp; Calibration Registry
              </CardTitle>
              <CardDescription className="text-xs mt-1">
                Zero-leakage chronological benchmark comparing Ridge Regression, Gradient Boosted
                Decision Trees (GBDT), and Random Forest against Climatology &amp; Persistence baselines
                across {registry.stationsEvaluated.length} Rwanda districts.
              </CardDescription>
            </div>
            {canManage && (
              <Button
                size="sm"
                onClick={handleRetrain}
                disabled={busyAction !== null}
                className="shrink-0"
              >
                {busyAction === 'retrain' ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                    Retraining (10 districts)…
                  </>
                ) : (
                  <>
                    <RefreshCw className="h-4 w-4 mr-1.5" />
                    Retrain &amp; Benchmark Live
                  </>
                )}
              </Button>
            )}
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="rounded-lg border bg-primary/5 border-primary/30 p-3">
              <p className="text-[11px] text-muted-foreground">Active Live Model</p>
              <p className="font-semibold text-sm mt-0.5 flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                {ML_MODEL_LABELS[registry.activeModel]}
              </p>
              <p className="text-[10px] text-muted-foreground mt-0.5">{registry.version}</p>
            </div>
            <div className="rounded-lg border bg-muted/30 p-3">
              <p className="text-[11px] text-muted-foreground">Chronological Split</p>
              <p className="font-semibold mt-0.5">
                {suite.trainSamples.toLocaleString()} train / {suite.testSamples.toLocaleString()} test
              </p>
              <p className="text-[10px] text-muted-foreground mt-0.5">Buffer: {suite.bufferGap}</p>
            </div>
            <div className="rounded-lg border bg-muted/30 p-3">
              <p className="text-[11px] text-muted-foreground">Best RMSE / Best Tuned F1</p>
              <p className="font-semibold mt-0.5 flex items-center gap-1">
                <Award className="h-3.5 w-3.5 text-amber-500" />
                {ML_MODEL_LABELS[suite.bestByRmse].split(' ')[0]} /{' '}
                {ML_MODEL_LABELS[suite.bestByF1].split(' ')[0]}
              </p>
              <p className="text-[10px] text-muted-foreground mt-0.5">
                Evaluated across {registry.stationsEvaluated.length} districts (5 provinces)
              </p>
            </div>
            <div className="rounded-lg border bg-muted/30 p-3">
              <p className="text-[11px] text-muted-foreground">Last Calibrated</p>
              <p className="font-semibold mt-0.5">
                {new Date(registry.trainedAt).toLocaleDateString()}
              </p>
              <p className="text-[10px] text-muted-foreground mt-0.5 truncate" title={registry.trainedBy}>
                By: {registry.trainedBy}
              </p>
            </div>
          </div>

          {/* Model Family Switcher (Admin) + Hazard Suite Selector */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              {(
                [
                  ['flood7d', '7-Day Flood'],
                  ['drought30dFuture', '30-Day Future Drought'],
                  ['drought60dCumulative', '60-Day Cumulative Drought'],
                ] as const
              ).map(([id, label]) => (
                <Button
                  key={id}
                  type="button"
                  size="sm"
                  variant={hazard === id ? 'default' : 'outline'}
                  className="h-8 text-xs"
                  onClick={() => setHazard(id)}
                >
                  {label}
                </Button>
              ))}
            </div>

            {canManage && (
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-xs text-muted-foreground mr-1">Activate:</span>
                {(['ridge', 'gbdt', 'random_forest'] as const).map((fam) => (
                  <Button
                    key={fam}
                    type="button"
                    size="sm"
                    variant={registry.activeModel === fam ? 'default' : 'outline'}
                    className="h-7 text-xs"
                    disabled={busyAction !== null || registry.activeModel === fam}
                    onClick={() => handleSetActive(fam)}
                  >
                    {fam === 'ridge' ? 'Ridge' : fam === 'gbdt' ? 'GBDT' : 'Random Forest'}
                  </Button>
                ))}
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Benchmark Table + Chart */}
      <div className="grid lg:grid-cols-5 gap-6">
        <Card className="lg:col-span-3 shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-primary" />
              Held-Out Test Benchmark Comparison ({suite.testPeriod})
            </CardTitle>
            <CardDescription className="text-xs">
              Lower RMSE and higher Skill Score / Pearson r / Tuned F1 indicate stronger generalization.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-t">
                <thead className="bg-muted/30 text-muted-foreground uppercase text-[11px]">
                  <tr>
                    <th className="px-3 py-2.5 font-semibold">Model</th>
                    <th className="px-3 py-2.5 font-semibold">RMSE</th>
                    <th className="px-3 py-2.5 font-semibold">MAE</th>
                    <th className="px-3 py-2.5 font-semibold">Pearson r</th>
                    <th className="px-3 py-2.5 font-semibold">Skill vs Clim</th>
                    <th className="px-3 py-2.5 font-semibold">F1 @0.4</th>
                    <th className="px-3 py-2.5 font-semibold">Tuned F1</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {suite.models.map((m) => {
                    const isActive = m.family === registry.activeModel;
                    const tuned = m.tunedMetrics ?? m.metrics;
                    return (
                      <tr
                        key={m.family}
                        className={`hover:bg-muted/30 ${isActive ? 'bg-primary/5' : ''}`}
                      >
                        <td className="px-3 py-2.5 font-medium whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <span>{m.label}</span>
                            {isActive && (
                              <Badge className="text-[10px] h-4 px-1.5 bg-emerald-600 text-white">
                                Active
                              </Badge>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 font-mono">{m.metrics.rmse.toFixed(4)}</td>
                        <td className="px-3 py-2.5 font-mono">{m.metrics.mae.toFixed(4)}</td>
                        <td className="px-3 py-2.5 font-mono">{m.metrics.pearsonR.toFixed(3)}</td>
                        <td
                          className={`px-3 py-2.5 font-mono font-semibold ${
                            m.metrics.skillScoreVsClimatology > 0
                              ? 'text-emerald-500'
                              : m.metrics.skillScoreVsClimatology < 0
                                ? 'text-red-500'
                                : 'text-muted-foreground'
                          }`}
                        >
                          {m.metrics.skillScoreVsClimatology >= 0 ? '+' : ''}
                          {(m.metrics.skillScoreVsClimatology * 100).toFixed(1)}%
                        </td>
                        <td className="px-3 py-2.5 font-mono">{m.metrics.f1.toFixed(3)}</td>
                        <td className="px-3 py-2.5 font-mono font-semibold">
                          {tuned.f1.toFixed(3)}{' '}
                          <span className="text-[10px] text-muted-foreground font-normal">
                            (@{tuned.triggerThreshold})
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        {/* Feature Importances */}
        <Card className="lg:col-span-2 shadow-sm">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-sm flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 text-amber-500" />
                Feature Importances
              </CardTitle>
              <select
                aria-label="Inspect model feature importances"
                value={inspectFamily}
                onChange={(e) => setInspectFamily(e.target.value as MlModelFamily)}
                className="h-7 rounded border border-input bg-background px-2 text-xs"
              >
                <option value="ridge">Ridge</option>
                <option value="gbdt">GBDT</option>
                <option value="random_forest">Random Forest</option>
              </select>
            </div>
            <CardDescription className="text-xs">
              Normalized predictor contribution for {ML_MODEL_LABELS[inspectFamily]}.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {importanceRows.map((row) => (
              <div key={row.feature} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-foreground font-medium">{row.feature}</span>
                  <span className="font-mono text-muted-foreground">{row.importancePct}%</span>
                </div>
                <div className="h-2 rounded-full bg-muted overflow-hidden">
                  <div
                    className="h-full bg-indigo-500 rounded-full"
                    style={{ width: `${Math.min(100, row.importancePct)}%` }}
                  />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Visual Comparison Chart */}
      <Card className="shadow-sm">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Visual Model Benchmark (RMSE vs. Pearson r vs. Tuned F1)</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 16, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                <XAxis dataKey="model" tick={{ fontSize: 11 }} />
                <YAxis domain={[0, 1]} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="RMSE" fill="#ef4444" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Pearson r" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Tuned F1" fill="#10b981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      {/* Per-District Evaluation Breakdown */}
      {stationEntries.length > 0 && (
        <Card className="shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">
              Per-District Held-Out Performance ({ML_MODEL_LABELS[inspectFamily]})
            </CardTitle>
            <CardDescription className="text-xs">
              Evaluation across {stationEntries.length} representative districts spanning all 5 provinces of Rwanda.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-t">
                <thead className="bg-muted/30 text-muted-foreground uppercase text-[11px]">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">District</th>
                    <th className="px-4 py-2.5 font-semibold">Samples</th>
                    <th className="px-4 py-2.5 font-semibold">RMSE</th>
                    <th className="px-4 py-2.5 font-semibold">Pearson r</th>
                    <th className="px-4 py-2.5 font-semibold">Skill vs Clim</th>
                    <th className="px-4 py-2.5 font-semibold">Precision</th>
                    <th className="px-4 py-2.5 font-semibold">Recall</th>
                    <th className="px-4 py-2.5 font-semibold">Tuned F1</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {stationEntries.map(([stationName, byFamily]) => {
                    const m = byFamily[inspectFamily];
                    if (!m) return null;
                    return (
                      <tr key={stationName} className="hover:bg-muted/30">
                        <td className="px-4 py-2 font-medium whitespace-nowrap">{stationName}</td>
                        <td className="px-4 py-2 font-mono">{m.n}</td>
                        <td className="px-4 py-2 font-mono">{m.rmse.toFixed(4)}</td>
                        <td className="px-4 py-2 font-mono">{m.pearsonR.toFixed(3)}</td>
                        <td className="px-4 py-2 font-mono">
                          {m.skillScoreVsClimatology >= 0 ? '+' : ''}
                          {(m.skillScoreVsClimatology * 100).toFixed(1)}%
                        </td>
                        <td className="px-4 py-2 font-mono">{m.precision.toFixed(3)}</td>
                        <td className="px-4 py-2 font-mono">{m.recall.toFixed(3)}</td>
                        <td className="px-4 py-2 font-mono font-semibold">{m.f1.toFixed(3)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
