'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useLocationPredictions } from '@/hooks/use-location-predictions';
import type { LocationPrediction } from '@/lib/server/location-prediction';
import type { ReportPredictionSection } from '@/lib/reports/export-report';

const fmtScore = (score: number | null, cls: string) =>
  score === null ? 'Unavailable' : `${Math.round(score * 100)} / 100 · ${cls}`;

const badgeStyle = (cls: string) => {
  switch (cls) {
    case 'high':
      return 'bg-orange-600 text-white border-orange-700';
    case 'moderate':
      return 'bg-amber-500 text-black border-amber-600';
    case 'low':
      return 'bg-emerald-600 text-white border-emerald-700';
    default:
      return 'bg-muted text-muted-foreground border-border';
  }
};

export function predictionReportSection(p: LocationPrediction): ReportPredictionSection {
  const f = p.flood;
  const d = p.drought;
  return {
    generatedAt: p.generatedAt,
    flood7d: {
      score: f.score,
      classification: f.classification,
      targetWindow: `${f.targetWindow.from} to ${f.targetWindow.to} (7 days)`,
      method: f.method,
      equation: f.methodology.equation,
      evaluationSummary: `Chronological held-out test (${f.evaluation.testPeriod}, n=${f.evaluation.testSamples}, 5 Rwanda provinces): RMSE ${f.evaluation.metrics.rmse} (Climatology ${f.evaluation.baselines.climatologyRmse}, Persistence ${f.evaluation.baselines.persistenceRmse}), r=${f.evaluation.metrics.pearsonR}, SS_clim +${(f.evaluation.metrics.skillScoreVsClimatology * 100).toFixed(1)}%, F1=${f.evaluation.metrics.f1} (ERA5 cross-check r=${f.era5CrossCheckSummary.pearsonR}, F1=${f.era5CrossCheckSummary.f1}).`,
      summary:
        f.score !== null
          ? `Experimental 7-day flood screen (${f.classification}). Forecast 7d rain ${f.inputs.forecast7dRainMm} mm (peak ${f.inputs.forecastPeakDailyRainMm} mm/day), antecedent 7d ${f.inputs.antecedent7dRainMm} mm, 1991–2020 normal ${f.inputs.targetClimatology7dMm} mm.`
          : `Unavailable. Missing inputs: ${f.missingInputs.join('; ')}.`,
    },
    drought30d: {
      score: d.score,
      cumulative60dScore: d.cumulative60dScore,
      cumulative60dWindow: `${d.cumulative60dWindow.from} to ${d.cumulative60dWindow.to}`,
      classification: d.classification,
      targetWindow: `${d.targetWindow.from} to ${d.targetWindow.to} (30 days)`,
      method: d.method,
      equation: `30d future: ${d.methodology.equationFuture30d} | 60d cumulative: ${d.methodology.equationCumulative60d}`,
      evaluationSummary: `Chronological held-out test (${d.evaluation.testPeriod}, n=${d.evaluation.testSamples}, 5 Rwanda provinces): 30d RMSE ${d.evaluation.metrics.rmse} (Climatology ${d.evaluation.baselines.climatologyRmse}, Persistence ${d.evaluation.baselines.persistenceRmse}), r=${d.evaluation.metrics.pearsonR}, SS_clim +${(d.evaluation.metrics.skillScoreVsClimatology * 100).toFixed(1)}%, F1=${d.evaluation.metrics.f1}; 60d cumulative RMSE ${d.cumulative60dEvaluation.rmse}, r=${d.cumulative60dEvaluation.pearsonR}, F1=${d.cumulative60dEvaluation.f1}.`,
      summary:
        d.score !== null
          ? `Experimental 30-day strictly-future drought screen (${d.classification}; cumulative 60d ending Day +30: ${fmtScore(d.cumulative60dScore, d.cumulative60dClassification)}). 7d NWP rain ${d.inputs.nwp7dRainMm} mm vs ${d.inputs.nwp7dClimatologyRainMm} mm normal; antecedent 30d drought ${Math.round((d.inputs.antecedent30dDroughtScore ?? 0) * 100)}/100.`
          : `Unavailable. Missing inputs: ${d.missingInputs.join('; ')}.`,
    },
  };
}

export function FuturePredictionsCard({
  lat,
  lon,
  compact = false,
}: {
  lat?: number | null;
  lon?: number | null;
  compact?: boolean;
}) {
  const { data: p, isLoading, error } = useLocationPredictions(lat, lon);

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <CardTitle className="text-base">Experimental future risk predictions</CardTitle>
          <Badge variant="outline" className="text-[10px] font-mono">
            analysisType: prediction
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        {!p ? (
          <p role="status" className="text-xs text-muted-foreground">
            {lat == null || lon == null
              ? 'Select a location inside Rwanda to generate 7-day flood and 30-day drought predictions.'
              : isLoading
                ? 'Running 7-day flood and 30-day drought prediction workflows…'
                : error?.message || 'Future prediction workflows unavailable.'}
          </p>
        ) : (
          <>
            <p className="text-xs text-muted-foreground">
              <strong className="text-foreground">{p.district.name} District</strong> ·{' '}
              {p.lat.toFixed(4)}°, {p.lon.toFixed(4)}° · Generated {p.generatedAt.slice(0, 16).replace('T', ' ')} UTC.
              Distinct from current assessment; different horizons are selected per hazard.
            </p>

            {/* WORKFLOW 1: SHORT-TERM 7-DAY FLOOD PREDICTION */}
            <div className="rounded-xl border p-3.5 space-y-3">
              <div className="flex items-start justify-between gap-2 flex-wrap">
                <div>
                  <span className="text-[11px] font-mono text-blue-600 dark:text-blue-400 block">
                    {p.flood.method} · Short-term 7-day horizon
                  </span>
                  <h4 className="font-semibold text-sm">7-Day Flood Hazard Prediction</h4>
                  <p className="text-xs text-muted-foreground">
                    Target window: {p.flood.targetWindow.from} to {p.flood.targetWindow.to}
                  </p>
                </div>
                <Badge className={`text-xs capitalize ${badgeStyle(p.flood.classification)}`}>
                  {fmtScore(p.flood.score, p.flood.classification)}
                </Badge>
              </div>

              {p.flood.missingInputs.length > 0 && (
                <div className="rounded bg-amber-500/10 border border-amber-500/30 p-2 text-xs">
                  <strong className="text-amber-700 dark:text-amber-300">Missing required inputs:</strong>
                  <ul className="list-disc pl-4 mt-1 text-muted-foreground">
                    {p.flood.missingInputs.map((m, i) => <li key={i}>{m}</li>)}
                  </ul>
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
                <div className="rounded border bg-muted/30 p-2">
                  <span className="text-[10px] text-muted-foreground block">NWP 7d Rain</span>
                  <strong>{p.flood.inputs.forecast7dRainMm ?? 'N/A'} mm</strong>
                </div>
                <div className="rounded border bg-muted/30 p-2">
                  <span className="text-[10px] text-muted-foreground block">NWP Peak Day</span>
                  <strong>{p.flood.inputs.forecastPeakDailyRainMm ?? 'N/A'} mm/d</strong>
                </div>
                <div className="rounded border bg-muted/30 p-2">
                  <span className="text-[10px] text-muted-foreground block">Antecedent 7d</span>
                  <strong>{p.flood.inputs.antecedent7dRainMm ?? 'N/A'} mm</strong>
                </div>
                <div className="rounded border bg-muted/30 p-2">
                  <span className="text-[10px] text-muted-foreground block">1991–2020 Normal</span>
                  <strong>{p.flood.inputs.targetClimatology7dMm ?? 'N/A'} mm</strong>
                </div>
              </div>

              {!compact && p.flood.dailyForecast.length > 0 && (
                <div className="space-y-1">
                  <span className="text-[11px] font-semibold text-muted-foreground block">
                    Daily Open-Meteo NWP forecast vs 1991–2020 daily normal (mm/day)
                  </span>
                  <div className="grid grid-cols-7 gap-1 text-center font-mono text-[10px]">
                    {p.flood.dailyForecast.map(d => (
                      <div key={d.date} className="rounded border p-1 bg-background">
                        <span className="text-muted-foreground block">{d.date.slice(5)}</span>
                        <strong>{d.forecastRainMm}</strong>
                        <span className="text-[9px] text-muted-foreground block">({d.climatologyRainMm})</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {p.flood.contributingFactors.length > 0 && (
                <div className="space-y-1 text-xs">
                  <span className="font-semibold text-muted-foreground block">
                    Contributing factors &amp; supplementary context
                  </span>
                  <ul className="space-y-1 text-muted-foreground">
                    {p.flood.contributingFactors.map((f, i) => (
                      <li key={i}>
                        <strong className="text-foreground">{f.name}:</strong> {f.value}{' '}
                        <span className="text-[11px]">
                          ({f.role === 'calibrated_predictor' ? 'calibrated' : 'context'} · {f.source})
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <details className="text-xs text-muted-foreground border-t pt-2">
                <summary className="cursor-pointer font-medium text-foreground">
                  Method, chronological evaluation &amp; limitations (Experimental)
                </summary>
                <div className="mt-2 space-y-1.5">
                  <p><strong>Outcome:</strong> {p.flood.outcome}.</p>
                  <p><strong>Horizon rationale:</strong> {p.flood.horizonJustification}</p>
                  <p><strong>Equation:</strong> <code>{p.flood.methodology.equation}</code></p>
                  <p>
                    <strong>Held-out test ({p.flood.evaluation.testPeriod}, n={p.flood.evaluation.testSamples}, 5 Rwanda provinces):</strong>{' '}
                    RMSE {p.flood.evaluation.metrics.rmse} (vs Climatology {p.flood.evaluation.baselines.climatologyRmse}, Persistence {p.flood.evaluation.baselines.persistenceRmse}),
                    MAE {p.flood.evaluation.metrics.mae}, r={p.flood.evaluation.metrics.pearsonR},
                    MSE skill +{(p.flood.evaluation.metrics.skillScoreVsClimatology * 100).toFixed(1)}% vs climatology / +{(p.flood.evaluation.metrics.skillScoreVsPersistence * 100).toFixed(1)}% vs persistence;
                    trigger ≥0.40 F1={p.flood.evaluation.metrics.f1} (ERA5 cross-check: r={p.flood.era5CrossCheckSummary.pearsonR}, F1={p.flood.era5CrossCheckSummary.f1}).
                  </p>
                  <ul className="list-disc pl-4 space-y-0.5">
                    {p.flood.limitations.map((l, i) => <li key={i}>{l}</li>)}
                  </ul>
                </div>
              </details>
            </div>

            {/* WORKFLOW 2: MEDIUM-TERM 30-DAY DROUGHT PREDICTION */}
            <div className="rounded-xl border p-3.5 space-y-3">
              <div className="flex items-start justify-between gap-2 flex-wrap">
                <div>
                  <span className="text-[11px] font-mono text-amber-600 dark:text-amber-400 block">
                    {p.drought.method} · Medium-term 30-day horizon
                  </span>
                  <h4 className="font-semibold text-sm">30-Day Drought Hazard Prediction</h4>
                  <p className="text-xs text-muted-foreground">
                    Future window: {p.drought.targetWindow.from} to {p.drought.targetWindow.to}
                  </p>
                </div>
                <Badge className={`text-xs capitalize ${badgeStyle(p.drought.classification)}`}>
                  {fmtScore(p.drought.score, p.drought.classification)}
                </Badge>
              </div>

              {p.drought.missingInputs.length > 0 && (
                <div className="rounded bg-amber-500/10 border border-amber-500/30 p-2 text-xs">
                  <strong className="text-amber-700 dark:text-amber-300">Missing required inputs:</strong>
                  <ul className="list-disc pl-4 mt-1 text-muted-foreground">
                    {p.drought.missingInputs.map((m, i) => <li key={i}>{m}</li>)}
                  </ul>
                </div>
              )}

              <div className="rounded-lg bg-muted/40 border p-2.5 text-xs flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <span className="font-semibold text-foreground block">
                    60-Day Cumulative Drought Trajectory (ending Day +30)
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    Window {p.drought.cumulative60dWindow.from} to {p.drought.cumulative60dWindow.to} (30d observed + 30d forward)
                  </span>
                </div>
                <Badge className={`text-xs capitalize ${badgeStyle(p.drought.cumulative60dClassification)}`}>
                  {fmtScore(p.drought.cumulative60dScore, p.drought.cumulative60dClassification)}
                </Badge>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
                <div className="rounded border bg-muted/30 p-2">
                  <span className="text-[10px] text-muted-foreground block">7d NWP Deficit</span>
                  <strong>
                    {p.drought.inputs.nwp7dRainDeficitFraction !== null
                      ? `${Math.round(p.drought.inputs.nwp7dRainDeficitFraction * 100)}%`
                      : 'N/A'}
                  </strong>
                </div>
                <div className="rounded border bg-muted/30 p-2">
                  <span className="text-[10px] text-muted-foreground block">30d Normal Rain</span>
                  <strong>{p.drought.inputs.target30dClimatologyRainMm ?? 'N/A'} mm</strong>
                </div>
                <div className="rounded border bg-muted/30 p-2">
                  <span className="text-[10px] text-muted-foreground block">Antecedent 30d</span>
                  <strong>
                    {p.drought.inputs.antecedent30dDroughtScore !== null
                      ? `${Math.round(p.drought.inputs.antecedent30dDroughtScore * 100)}/100`
                      : 'N/A'}
                  </strong>
                </div>
                <div className="rounded border bg-muted/30 p-2">
                  <span className="text-[10px] text-muted-foreground block">SEAS5 d17–30</span>
                  <strong>
                    {p.drought.supplementaryContext.seasonalEnsembleDays17to30
                      ? `${p.drought.supplementaryContext.seasonalEnsembleDays17to30.rainSumMm.median} mm`
                      : 'N/A'}
                  </strong>
                </div>
              </div>

              {p.drought.contributingFactors.length > 0 && (
                <div className="space-y-1 text-xs">
                  <span className="font-semibold text-muted-foreground block">
                    Contributing factors &amp; supplementary outlook
                  </span>
                  <ul className="space-y-1 text-muted-foreground">
                    {p.drought.contributingFactors.map((f, i) => (
                      <li key={i}>
                        <strong className="text-foreground">{f.name}:</strong> {f.value}{' '}
                        <span className="text-[11px]">
                          ({f.role === 'calibrated_predictor' ? 'calibrated' : 'context'} · {f.source})
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <details className="text-xs text-muted-foreground border-t pt-2">
                <summary className="cursor-pointer font-medium text-foreground">
                  Method, chronological evaluation &amp; limitations (Experimental)
                </summary>
                <div className="mt-2 space-y-1.5">
                  <p><strong>Outcome:</strong> {p.drought.outcome}.</p>
                  <p><strong>Horizon rationale:</strong> {p.drought.horizonJustification}</p>
                  <p><strong>30-day future equation:</strong> <code>{p.drought.methodology.equationFuture30d}</code></p>
                  <p><strong>60-day cumulative equation:</strong> <code>{p.drought.methodology.equationCumulative60d}</code></p>
                  <p>
                    <strong>Held-out test ({p.drought.evaluation.testPeriod}, n={p.drought.evaluation.testSamples}, 5 Rwanda provinces):</strong>{' '}
                    Strictly-future 30d RMSE {p.drought.evaluation.metrics.rmse} (vs Climatology {p.drought.evaluation.baselines.climatologyRmse}, Persistence {p.drought.evaluation.baselines.persistenceRmse}),
                    r={p.drought.evaluation.metrics.pearsonR},
                    MSE skill +{(p.drought.evaluation.metrics.skillScoreVsClimatology * 100).toFixed(1)}% vs climatology / +{(p.drought.evaluation.metrics.skillScoreVsPersistence * 100).toFixed(1)}% vs persistence, F1={p.drought.evaluation.metrics.f1}.
                    Cumulative 60d trajectory: RMSE {p.drought.cumulative60dEvaluation.rmse}, r={p.drought.cumulative60dEvaluation.pearsonR}, SS_clim +{(p.drought.cumulative60dEvaluation.skillScoreVsClimatology * 100).toFixed(1)}%, F1={p.drought.cumulative60dEvaluation.f1}.
                  </p>
                  <ul className="list-disc pl-4 space-y-0.5">
                    {p.drought.limitations.map((l, i) => <li key={i}>{l}</li>)}
                  </ul>
                </div>
              </details>
            </div>

            <p className="text-[11px] text-muted-foreground">
              <strong>Institutional &amp; vulnerability separation:</strong> These are experimental ISI research forecasts, not REMA operational systems or official Meteo Rwanda forecasts. Historical district vulnerability ({p.district.name}: exposure {p.district.exposure.toFixed(3)}, vulnerability {p.district.vulnerability.toFixed(3)}, REMA 2018 Table 3.12) is separate historical administrative context.
            </p>
          </>
        )}
      </CardContent>
    </Card>
  );
}
