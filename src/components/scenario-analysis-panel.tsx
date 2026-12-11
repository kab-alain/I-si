'use client';

import { useMemo, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  SlidersHorizontal,
  RotateCcw,
  Download,
  AlertTriangle,
  TrendingUp,
  TrendingDown,
  ShieldAlert,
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
  ReferenceLine,
} from 'recharts';
import {
  evaluateClimateScenario,
  SCENARIO_PRESETS,
  type ScenarioBaselineInputs,
  type ScenarioParameters,
} from '@/lib/data/scenario-analysis';
import { escapeHtml } from '@/lib/utils/escape-html';
import toast from 'react-hot-toast';

interface ScenarioAnalysisPanelProps {
  district: string;
  province: string;
  peakDailyRainMm?: number | null;
  rain7dMm?: number | null;
  rain30dMm?: number | null;
  normal30dMm?: number | null;
  tempAnomalyC?: number | null;
  forecastPeakDailyMm?: number | null;
  forecastTotal7dMm?: number | null;
}

export function ScenarioAnalysisPanel({
  district,
  province,
  peakDailyRainMm,
  rain7dMm,
  rain30dMm,
  normal30dMm,
  tempAnomalyC,
  forecastPeakDailyMm,
  forecastTotal7dMm,
}: ScenarioAnalysisPanelProps) {
  const [params, setParams] = useState<ScenarioParameters>({
    ...SCENARIO_PRESETS[0].params,
  });
  const [activePresetId, setActivePresetId] = useState<string>('baseline');

  const baselineInputs: ScenarioBaselineInputs = useMemo(
    () => ({
      district,
      province,
      peakDailyRainMm: typeof peakDailyRainMm === 'number' && Number.isFinite(peakDailyRainMm) ? peakDailyRainMm : 18,
      rain7dMm: typeof rain7dMm === 'number' && Number.isFinite(rain7dMm) ? rain7dMm : 42,
      rain30dMm: typeof rain30dMm === 'number' && Number.isFinite(rain30dMm) ? rain30dMm : 95,
      normal30dMm: typeof normal30dMm === 'number' && Number.isFinite(normal30dMm) && normal30dMm > 0 ? normal30dMm : 110,
      tempAnomalyC: typeof tempAnomalyC === 'number' && Number.isFinite(tempAnomalyC) ? tempAnomalyC : 0.4,
      forecastPeakDailyMm:
        typeof forecastPeakDailyMm === 'number' && Number.isFinite(forecastPeakDailyMm)
          ? forecastPeakDailyMm
          : undefined,
      forecastTotal7dMm:
        typeof forecastTotal7dMm === 'number' && Number.isFinite(forecastTotal7dMm)
          ? forecastTotal7dMm
          : undefined,
    }),
    [
      district,
      province,
      peakDailyRainMm,
      rain7dMm,
      rain30dMm,
      normal30dMm,
      tempAnomalyC,
      forecastPeakDailyMm,
      forecastTotal7dMm,
    ]
  );

  const hasLiveBaseline =
    typeof rain30dMm === 'number' && typeof peakDailyRainMm === 'number';

  const result = useMemo(
    () => evaluateClimateScenario(baselineInputs, params),
    [baselineInputs, params]
  );

  const chartData = [
    {
      metric: 'Current Flood',
      Baseline: result.currentFlood.baselinePct,
      Scenario: result.currentFlood.scenarioPct,
    },
    {
      metric: '7d Flood Pred.',
      Baseline: result.predictedFlood7d.baselinePct,
      Scenario: result.predictedFlood7d.scenarioPct,
    },
    {
      metric: 'Current Drought',
      Baseline: result.currentDrought.baselinePct,
      Scenario: result.currentDrought.scenarioPct,
    },
    {
      metric: '30d Drought Pred.',
      Baseline: result.predictedDrought30d.baselinePct,
      Scenario: result.predictedDrought30d.scenarioPct,
    },
  ];

  const metrics = [
    result.currentFlood,
    result.predictedFlood7d,
    result.currentDrought,
    result.predictedDrought30d,
  ];

  const updateParam = <K extends keyof ScenarioParameters>(key: K, val: number) => {
    setActivePresetId('custom');
    setParams((prev) => ({ ...prev, [key]: val }));
  };

  const handleExportJson = () => {
    const blob = new Blob(
      [
        JSON.stringify(
          {
            exportedAt: new Date().toISOString(),
            baselineInputs,
            scenarioResult: result,
          },
          null,
          2
        ),
      ],
      { type: 'application/json' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `isi-scenario-${district.toLowerCase().replace(/\s+/g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported scenario analysis JSON for ${district}`);
  };

  const handleExportHtml = () => {
    const rowsHtml = metrics
      .map(
        (m) => `
      <tr>
        <td style="padding:8px;border:1px solid #d1d5db;">${escapeHtml(m.label)}</td>
        <td style="padding:8px;border:1px solid #d1d5db;">${m.baselinePct}/100 (${escapeHtml(m.baselineBand)})</td>
        <td style="padding:8px;border:1px solid #d1d5db;"><strong>${m.scenarioPct}/100 (${escapeHtml(m.scenarioBand)})</strong></td>
        <td style="padding:8px;border:1px solid #d1d5db;">${m.deltaPoints >= 0 ? '+' : ''}${m.deltaPoints} pts</td>
        <td style="padding:8px;border:1px solid #d1d5db;">${m.crossesAlertThreshold ? `EXCEEDS (${m.alertThresholdPct})` : `Below (${m.alertThresholdPct})`}</td>
      </tr>`
      )
      .join('');

    const recsHtml = result.policyRecommendations
      .map((r) => `<li style="margin-bottom:6px;">${escapeHtml(r)}</li>`)
      .join('');

    const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><title>ISI Scenario Analysis — ${escapeHtml(district)}</title></head>
<body style="font-family:Arial,sans-serif;max-width:860px;margin:24px auto;color:#111827;line-height:1.5;">
  <h1 style="margin-bottom:4px;">Climate Scenario Analysis Brief — ${escapeHtml(district)} District</h1>
  <p style="color:#4b5563;margin-top:0;">${escapeHtml(province)} · Generated ${escapeHtml(new Date().toLocaleString())} · ISI App (REMA Academic Case Study)</p>
  <h3>Simulated Perturbations</h3>
  <ul>
    <li>Rainfall Change: <strong>${params.rainfallChangePct >= 0 ? '+' : ''}${params.rainfallChangePct}%</strong></li>
    <li>Temperature Shift: <strong>${params.tempShiftC >= 0 ? '+' : ''}${params.tempShiftC.toFixed(1)} °C</strong></li>
    <li>Extra Dry-Spell Days: <strong>+${params.drySpellExtraDays} days</strong></li>
    <li>Antecedent Catchment Wetness: <strong>${params.antecedentWetnessPct >= 0 ? '+' : ''}${params.antecedentWetnessPct}%</strong></li>
  </ul>
  <h3>Baseline vs. Scenario Hazard Scores</h3>
  <table style="width:100%;border-collapse:collapse;font-size:14px;">
    <thead>
      <tr style="background:#f3f4f6;text-align:left;">
        <th style="padding:8px;border:1px solid #d1d5db;">Indicator</th>
        <th style="padding:8px;border:1px solid #d1d5db;">Baseline</th>
        <th style="padding:8px;border:1px solid #d1d5db;">Scenario</th>
        <th style="padding:8px;border:1px solid #d1d5db;">Delta</th>
        <th style="padding:8px;border:1px solid #d1d5db;">Alert Threshold</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <h3>Decision-Support &amp; Adaptation Recommendations</h3>
  <ul>${recsHtml}</ul>
  <p style="font-size:12px;color:#6b7280;border-top:1px solid #e5e7eb;padding-top:10px;">
    Note: What-If scenario outputs are deterministic academic stress tests computed using ISI-hazard-screen-v1 and calibrated ISI-predict-v1 equations. They do not constitute official Meteo Rwanda forecasts or national emergency warnings.
  </p>
</body>
</html>`;

    const win = window.open('', '_blank', 'noopener,noreferrer');
    if (win) {
      win.document.write(html);
      win.document.close();
      win.focus();
    } else {
      const blob = new Blob([html], { type: 'text/html' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `isi-scenario-${district.toLowerCase().replace(/\s+/g, '-')}.html`;
      a.click();
      URL.revokeObjectURL(url);
    }
    toast.success(`Opened printable scenario brief for ${district}`);
  };

  return (
    <div className="space-y-6">
      <Card className="shadow-sm">
        <CardHeader>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <SlidersHorizontal className="h-5 w-5 text-indigo-500" />
                Interactive Climate Scenario Analysis ({district} District)
              </CardTitle>
              <CardDescription className="text-xs mt-1">
                Stress-test flood and drought risk indicators under hypothetical rainfall, temperature,
                dry-spell, and catchment saturation scenarios for adaptation &amp; policy planning.
              </CardDescription>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <Button size="sm" variant="outline" className="h-8 text-xs" onClick={handleExportHtml}>
                <Download className="h-3.5 w-3.5 mr-1.5" />
                Print Brief
              </Button>
              <Button size="sm" variant="outline" className="h-8 text-xs" onClick={handleExportJson}>
                <Download className="h-3.5 w-3.5 mr-1.5" />
                JSON
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="h-8 text-xs"
                onClick={() => {
                  setParams({ ...SCENARIO_PRESETS[0].params });
                  setActivePresetId('baseline');
                }}
              >
                <RotateCcw className="h-3.5 w-3.5 mr-1" />
                Reset
              </Button>
            </div>
          </div>

          {!hasLiveBaseline && (
            <Badge variant="outline" className="w-fit text-[11px] text-amber-500 border-amber-500/40">
              Using representative baseline inputs while live district observations load
            </Badge>
          )}
        </CardHeader>

        <CardContent className="space-y-6">
          {/* Policy Scenario Presets */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Rwanda Policy Scenario Presets
            </p>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {SCENARIO_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setParams({ ...preset.params });
                    setActivePresetId(preset.id);
                  }}
                  className={`text-left rounded-lg border p-3 transition-colors ${
                    activePresetId === preset.id
                      ? 'border-primary bg-primary/10'
                      : 'bg-muted/30 hover:bg-muted/60'
                  }`}
                >
                  <p className="text-xs font-semibold text-foreground">{preset.label}</p>
                  <p className="text-[11px] text-muted-foreground mt-0.5 line-clamp-2">
                    {preset.description}
                  </p>
                </button>
              ))}
            </div>
          </div>

          {/* Interactive Sliders */}
          <div className="grid sm:grid-cols-2 gap-4 rounded-lg border bg-muted/20 p-4">
            <label className="space-y-1.5 block">
              <div className="flex justify-between text-xs">
                <span className="font-medium">Rainfall Perturbation</span>
                <span className="font-mono font-semibold text-primary">
                  {params.rainfallChangePct >= 0 ? '+' : ''}
                  {params.rainfallChangePct}%
                </span>
              </div>
              <input
                type="range"
                min={-60}
                max={150}
                step={5}
                value={params.rainfallChangePct}
                onChange={(e) => updateParam('rainfallChangePct', Number(e.target.value))}
                className="w-full accent-primary"
              />
              <div className="flex justify-between text-[10px] text-muted-foreground">
                <span>-60% (severe deficit)</span>
                <span>0%</span>
                <span>+150% (extreme deluge)</span>
              </div>
            </label>

            <label className="space-y-1.5 block">
              <div className="flex justify-between text-xs">
                <span className="font-medium">Temperature Shift</span>
                <span className="font-mono font-semibold text-primary">
                  {params.tempShiftC >= 0 ? '+' : ''}
                  {params.tempShiftC.toFixed(1)} °C
                </span>
              </div>
              <input
                type="range"
                min={-1}
                max={4}
                step={0.1}
                value={params.tempShiftC}
                onChange={(e) => updateParam('tempShiftC', Number(e.target.value))}
                className="w-full accent-primary"
              />
              <div className="flex justify-between text-[10px] text-muted-foreground">
                <span>-1.0°C</span>
                <span>+1.5°C</span>
                <span>+4.0°C (extreme heat)</span>
              </div>
            </label>

            <label className="space-y-1.5 block">
              <div className="flex justify-between text-xs">
                <span className="font-medium">Extended Dry-Spell Duration</span>
                <span className="font-mono font-semibold text-primary">
                  +{params.drySpellExtraDays} days
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={30}
                step={1}
                value={params.drySpellExtraDays}
                onChange={(e) => updateParam('drySpellExtraDays', Number(e.target.value))}
                className="w-full accent-primary"
              />
              <div className="flex justify-between text-[10px] text-muted-foreground">
                <span>0 days</span>
                <span>+15 days</span>
                <span>+30 days</span>
              </div>
            </label>

            <label className="space-y-1.5 block">
              <div className="flex justify-between text-xs">
                <span className="font-medium">Antecedent Soil Wetness</span>
                <span className="font-mono font-semibold text-primary">
                  {params.antecedentWetnessPct >= 0 ? '+' : ''}
                  {params.antecedentWetnessPct}%
                </span>
              </div>
              <input
                type="range"
                min={-50}
                max={100}
                step={5}
                value={params.antecedentWetnessPct}
                onChange={(e) => updateParam('antecedentWetnessPct', Number(e.target.value))}
                className="w-full accent-primary"
              />
              <div className="flex justify-between text-[10px] text-muted-foreground">
                <span>-50% (dry soil)</span>
                <span>0%</span>
                <span>+100% (saturated)</span>
              </div>
            </label>
          </div>

          {/* 4 Metric Comparison Cards */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {metrics.map((m) => (
              <div
                key={m.label}
                className={`rounded-lg border p-3.5 space-y-2 ${
                  m.crossesAlertThreshold ? 'border-destructive/60 bg-destructive/5' : 'bg-card'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-medium text-muted-foreground">{m.label}</span>
                  {m.crossesAlertThreshold && (
                    <Badge variant="destructive" className="text-[10px] px-1.5 py-0">
                      <AlertTriangle className="h-3 w-3 mr-0.5" />
                      Alert
                    </Badge>
                  )}
                </div>
                <div className="flex items-baseline justify-between">
                  <div className="text-2xl font-bold">{m.scenarioPct}%</div>
                  <div
                    className={`flex items-center text-xs font-semibold ${
                      m.deltaPoints > 0
                        ? 'text-red-500'
                        : m.deltaPoints < 0
                          ? 'text-emerald-500'
                          : 'text-muted-foreground'
                    }`}
                  >
                    {m.deltaPoints > 0 ? (
                      <TrendingUp className="h-3.5 w-3.5 mr-0.5" />
                    ) : m.deltaPoints < 0 ? (
                      <TrendingDown className="h-3.5 w-3.5 mr-0.5" />
                    ) : null}
                    {m.deltaPoints >= 0 ? '+' : ''}
                    {m.deltaPoints} pts
                  </div>
                </div>
                <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                  <span>Baseline: {m.baselinePct}%</span>
                  <Badge variant="outline" className="text-[10px]">
                    {m.baselineBand} → {m.scenarioBand}
                  </Badge>
                </div>
              </div>
            ))}
          </div>

          {/* Comparison Bar Chart */}
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                <XAxis dataKey="metric" tick={{ fontSize: 11 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} unit="%" />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <ReferenceLine y={75} stroke="#f59e0b" strokeDasharray="4 4" />
                <Bar dataKey="Baseline" fill="#64748b" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Scenario" fill="#4f46e5" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Perturbed Inputs & Policy Recommendations */}
          <div className="grid md:grid-cols-2 gap-4">
            <div className="rounded-lg border bg-muted/30 p-3.5 space-y-2 text-xs">
              <p className="font-semibold flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-primary" />
                Simulated Meteorological Inputs
              </p>
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div>
                  Peak Daily Rain: <strong>{result.perturbedInputs.peakDailyRainMm} mm/day</strong>
                </div>
                <div>
                  7-Day Rain Sum: <strong>{result.perturbedInputs.rain7dMm} mm</strong>
                </div>
                <div>
                  30-Day Rain Sum: <strong>{result.perturbedInputs.rain30dMm} mm</strong>
                </div>
                <div>
                  Temp Anomaly: <strong>{result.perturbedInputs.tempAnomalyC >= 0 ? '+' : ''}{result.perturbedInputs.tempAnomalyC}°C</strong>
                </div>
              </div>
            </div>

            <div className="rounded-lg border bg-muted/30 p-3.5 space-y-2 text-xs">
              <p className="font-semibold flex items-center gap-1.5">
                <ShieldAlert className="h-3.5 w-3.5 text-amber-500" />
                Policy &amp; Adaptation Guidance
              </p>
              <ul className="space-y-1.5 text-[11px] text-muted-foreground list-disc pl-4">
                {result.policyRecommendations.map((rec, i) => (
                  <li key={i}>{rec}</li>
                ))}
              </ul>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
