'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DownloadReportIconButton } from '@/components/download-report-button';
import { useLocationAnalytics } from '@/hooks/use-location-analytics';
import { AlertBanner } from '@/components/alert-banner';
import { useEarlyWarningAlerts } from '@/hooks/use-early-warning-alerts';
import { RiskRecommendations } from '@/components/risk-recommendations';
import type { LocationAssessment } from '@/lib/server/location-assessment';
import type { LocationPrediction } from '@/lib/server/location-prediction';
import { predictionReportSection } from '@/components/future-predictions-card';
import { useLocationPredictions } from '@/hooks/use-location-predictions';

const fmt = (n: number | null | undefined, unit = '', digits = 1) =>
  n == null || !Number.isFinite(n) ? 'Unavailable' : `${n.toFixed(digits)}${unit}`;

const level = (n: number | null) =>
  n === null ? 'unknown' : n >= 0.75 ? 'high' : n >= 0.4 ? 'moderate' : 'low';

const score = (n: number | null) =>
  n === null ? 'Unavailable' : `${Math.round(n * 100)} / 100 · ${level(n)} (provisional screen)`;

export function assessmentReport(a: LocationAssessment, p?: LocationPrediction | null) {
  const missingText =
    a.missingInputs.length > 0 ? ` Missing inputs: ${a.missingInputs.join('; ')}.` : '';
  const spectralText = a.spectral
    ? ` Sentinel-2 L2A (${a.spectral.day}, ${a.spectral.validPixels}/${a.spectral.sampleCount} valid pixels): NDVI ${fmt(a.spectral.ndvi, '', 3)}, NDWI ${fmt(a.spectral.ndwi, '', 3)}, NDMI ${fmt(a.spectral.ndmi, '', 3)}.`
    : ` Optical spectral indices unavailable (${a.spectralReason}).`;
  const terrainText = a.terrain
    ? ` Terrain (${a.terrain.provider} / ${a.terrain.dataset}, ${a.terrain.resolution}): elevation ${fmt(a.terrain.elevation, ' m', 0)}, local slope ${fmt(a.terrain.slope, '°')}.`
    : ' Terrain context unavailable.';

  return {
    location: `${a.district.name} (${a.lat.toFixed(4)}, ${a.lon.toFixed(4)})`,
    floodRisk: a.flood,
    droughtRisk: a.drought,
    timestamp: a.generatedAt,
    timeRange: a.from && a.asOf ? `${a.from} to ${a.asOf}` : 'Observations unavailable',
    prediction: p ? predictionReportSection(p) : undefined,
    assessment:
      `Provisional physical hazard screen (${a.method}, unvalidated) · ${a.source} · ${a.resolution}. ` +
      `Peak daily rain ${fmt(a.peak, ' mm/day')}, 7-day total ${fmt(a.rain7, ' mm')}, ` +
      `30-day total ${fmt(a.rain30, ' mm')}, 1991–2020 day-weighted monthly reference ${fmt(a.normal30, ' mm')}, ` +
      `30-day mean temperature anomaly ${fmt(a.anomaly, ' °C')}.` +
      missingText +
      terrainText +
      spectralText +
      ` Separate historical district context (${a.district.source}): ` +
      `exposure ${a.district.exposure.toFixed(3)}, vulnerability ${a.district.vulnerability.toFixed(3)} (district-level 2018 baseline, not current site hazard or probability).`,
  };
}

export function SpectralIndicators({ data }: { data: LocationAssessment }) {
  const s = data.spectral;
  return (
    <div className="space-y-1 text-sm">
      <h4 className="font-semibold">Optical vegetation and surface water</h4>
      {s ? (
        <>
          <p>
            NDVI {fmt(s.ndvi, '', 3)} · NDWI {fmt(s.ndwi, '', 3)} · NDMI {fmt(s.ndmi, '', 3)}{' '}
            <span className="text-xs text-muted-foreground">(dimensionless, −1 to +1)</span>
          </p>
          <p className="text-xs text-muted-foreground">
            {s.provider} · {s.dataset} · Scene date {s.day} · {s.validPixels}/{s.sampleCount} valid
            pixels ({Math.round(s.validFraction * 100)}%). {s.spatialSupport}.
          </p>
          <p className="text-xs text-muted-foreground">
            Quality mask: {s.qualityMask}. {s.limitations}
          </p>
        </>
      ) : (
        <>
          <p>NDVI, NDWI and NDMI unavailable.</p>
          <p className="text-xs text-muted-foreground">
            Status ({data.spectralStatus.replaceAll('_', ' ')}): {data.spectralReason}
          </p>
        </>
      )}
      <p className="text-xs text-muted-foreground">
        Land-cover classes and direct field soil-moisture observations are unavailable.
      </p>
    </div>
  );
}

export function CurrentAssessmentCard({
  lat,
  lon,
  actions = false,
}: {
  lat?: number | null;
  lon?: number | null;
  actions?: boolean;
}) {
  const { data: a, isLoading, error } = useLocationAnalytics(lat, lon);
  const { data: prediction } = useLocationPredictions(lat, lon, actions && lat != null && lon != null);
  const { alerts, dismissAlert } = useEarlyWarningAlerts({
    lat,
    lon,
    floodScore: a?.flood ?? undefined,
    droughtScore: a?.drought ?? undefined,
    analysisType: 'assessment',
    method: a?.method,
    locationLabel: a?.district.name,
    enabled: actions && a?.flood != null && a?.drought != null && !a.isStale,
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Current environmental hazard screening</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        {!a ? (
          <p role="status">
            {lat == null || lon == null
              ? 'Select a location inside Rwanda on the map.'
              : isLoading
                ? 'Loading environmental observations…'
                : error?.message || 'Environmental assessment unavailable.'}
          </p>
        ) : (
          <>
            {/* 1. Location & Coverage */}
            <div className="space-y-0.5">
              <p className="font-medium">
                {a.district.name} District · {fmt(a.lat, '°', 4)}, {fmt(a.lon, '°', 4)} (WGS84)
              </p>
              <p className="text-xs text-muted-foreground">
                {a.from && a.asOf
                  ? `Observed window: ${a.from} to ${a.asOf} (${a.dataLagDays} day${a.dataLagDays === 1 ? '' : 's'} behind query date)`
                  : 'No valid recent meteorological window returned'}
                {' · '}Generated {a.generatedAt.slice(0, 10)}
              </p>
              {a.isStale && (
                <p className="text-xs font-medium text-amber-600 dark:text-amber-400">
                  Observation data is stale or absent (exceeds {a.maxLagDays}-day freshness limit).
                  Current hazard screening scores are withheld rather than treated as low risk.
                </p>
              )}
            </div>

            {/* 2. Current Physical Hazard Screening (Provisional) */}
            <div className="rounded-lg border p-3 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h4 className="font-semibold text-xs uppercase tracking-wide text-muted-foreground">
                  Current physical hazard indicators (provisional · unvalidated)
                </h4>
                <span className="text-[11px] font-mono text-muted-foreground">{a.method}</span>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <h5 className="font-semibold">Rainfall-driven flood screen</h5>
                  <strong>{score(a.flood)}</strong>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Peak day {fmt(a.peak, ' mm/day')} (50 mm/day benchmark) · 7-day total{' '}
                    {fmt(a.rain7, ' mm')} (100 mm benchmark)
                  </p>
                </div>
                <div>
                  <h5 className="font-semibold">Meteorological drought screen</h5>
                  <strong>{score(a.drought)}</strong>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    30-day rain {fmt(a.rain30, ' mm')} vs 1991–2020 reference{' '}
                    {fmt(a.normal30, ' mm')} · 30-day temp anomaly {fmt(a.anomaly, ' °C')} (+3 °C
                    benchmark)
                  </p>
                </div>
              </div>

              <p className="text-xs">
                Latest daily mean temperature (T2M): {fmt(a.temperature, ' °C')}. Window
                completeness: 7-day rain {a.weekRainDays}/7, 30-day rain {a.rainDays}/30, 30-day
                temperature {a.temperatureDays}/30.
              </p>

              {a.missingInputs.length > 0 && (
                <div className="rounded bg-amber-500/10 border border-amber-500/30 p-2 text-xs">
                  <strong className="block text-amber-700 dark:text-amber-300">
                    Missing or incomplete inputs:
                  </strong>
                  <ul className="list-disc pl-4 mt-1 space-y-0.5 text-muted-foreground">
                    {a.missingInputs.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}

              <p className="text-xs text-muted-foreground">
                <strong>Provider &amp; resolution:</strong> {a.source} · {a.resolution}.{' '}
                <strong>Reference method:</strong> {a.referenceMethod}.{' '}
                <strong>Limitations:</strong> Provisional screening benchmarks (0–1) only—not
                validated hazard probabilities, flood-extent maps, or official Meteo Rwanda
                forecasts.
              </p>
            </div>

            {/* 3. Local Terrain Context */}
            <div className="space-y-1">
              <h4 className="font-semibold">Point terrain context</h4>
              {a.terrain ? (
                <>
                  <p>
                    Elevation {fmt(a.terrain.elevation, ' m', 0)} · local slope{' '}
                    {fmt(a.terrain.slope, '°')} · downslope aspect{' '}
                    {a.terrain.aspect === null ? 'Flat / undefined' : fmt(a.terrain.aspect, '°', 0)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {a.terrain.provider} ({a.terrain.dataset}, {a.terrain.resolution}).{' '}
                    {a.terrain.method}. {a.terrain.limitations}
                  </p>
                </>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Elevation and local slope unavailable from Open-Meteo Elevation API.
                </p>
              )}
            </div>

            {/* 4. Optical Spectral Context */}
            <SpectralIndicators data={a} />

            {/* 5. Separate Historical District Vulnerability Context (REMA 2018) */}
            <div className="rounded-lg border bg-muted/30 p-3 space-y-1">
              <h4 className="font-semibold text-xs uppercase tracking-wide text-muted-foreground">
                Historical district context (REMA, 2018) — separate from current physical hazard
              </h4>
              <p>
                {a.district.name} District · Exposure index{' '}
                <strong>{a.district.exposure.toFixed(3)}</strong> · Vulnerability index{' '}
                <strong>{a.district.vulnerability.toFixed(3)}</strong>{' '}
                <span className="text-xs text-muted-foreground">(0–1 scale, 2018 baseline)</span>
              </p>
              <p className="text-xs text-muted-foreground">
                Source: {a.district.source}. {a.district.note} Boundaries:{' '}
                {a.district.boundaryAttribution}
              </p>
            </div>

            {actions && (
              <>
                <AlertBanner alerts={alerts} onDismiss={dismissAlert} />
                {a.flood !== null && a.drought !== null && !a.isStale && (
                  <RiskRecommendations
                    floodLevel={level(a.flood)}
                    droughtLevel={level(a.drought)}
                    compact
                  />
                )}
                <DownloadReportIconButton reportData={assessmentReport(a, prediction)} />
              </>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
