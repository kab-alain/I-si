'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { DownloadReportIconButton } from '@/components/download-report-button';
import { useLocationAnalytics } from '@/hooks/use-location-analytics';
import { AlertBanner } from '@/components/alert-banner';
import { useEarlyWarningAlerts } from '@/hooks/use-early-warning-alerts';
import { RiskRecommendations } from '@/components/risk-recommendations';
import type { LocationAssessment } from '@/lib/server/location-assessment';
import type { LocationPrediction } from '@/lib/server/location-prediction';
import { predictionReportSection } from '@/components/future-predictions-card';
import { useLocationPredictions } from '@/hooks/use-location-predictions';
import { getProvinceForDistrict } from '@/lib/data/rwanda-districts';
import { buildCurrentVsFutureComparison } from '@/lib/data/risk-comparison';
import type { ReportData, ReportDataSource, ReportFactor } from '@/lib/reports/export-report';

const fmt = (n: number | null | undefined, unit = '', digits = 1) =>
  n == null || !Number.isFinite(n) ? 'Unavailable' : `${n.toFixed(digits)}${unit}`;

const level = (n: number | null) =>
  n === null ? 'unknown' : n >= 0.75 ? 'high' : n >= 0.4 ? 'moderate' : 'low';

const score = (n: number | null) =>
  n === null ? 'Unavailable' : `${Math.round(n * 100)} / 100 · ${level(n)} (provisional screen)`;

export function assessmentReport(a: LocationAssessment, p?: LocationPrediction | null): ReportData {
  const province = getProvinceForDistrict(a.district.name) ?? undefined;
  const observedWindow = a.from && a.asOf ? `${a.from} to ${a.asOf}` : 'Observations unavailable';
  const missingText =
    a.missingInputs.length > 0 ? ` Missing inputs: ${a.missingInputs.join('; ')}.` : '';
  const spectralText = a.spectral
    ? ` Sentinel-2 L2A (${a.spectral.day}, ${a.spectral.validPixels}/${a.spectral.sampleCount} valid pixels): NDVI ${fmt(a.spectral.ndvi, '', 3)}, NDWI ${fmt(a.spectral.ndwi, '', 3)}, NDMI ${fmt(a.spectral.ndmi, '', 3)}.`
    : ` Optical spectral indices unavailable (${a.spectralReason}).`;
  const terrainText = a.terrain
    ? ` Terrain (${a.terrain.provider} / ${a.terrain.dataset}, ${a.terrain.resolution}): elevation ${fmt(a.terrain.elevation, ' m', 0)}, local slope ${fmt(a.terrain.slope, '°')}.`
    : ' Terrain context unavailable.';

  const dataSources: ReportDataSource[] = [
    {
      name: a.source,
      role: 'Current meteorological observations & 1991–2020 climatology (ISI-hazard-screen-v1)',
      resolution: a.resolution,
      period: observedWindow,
    },
    {
      name: a.terrain ? `${a.terrain.provider} (${a.terrain.dataset})` : 'Open-Meteo Elevation (Copernicus DEM GLO-90)',
      role: 'Point terrain elevation, local slope & aspect context',
      resolution: a.terrain?.resolution ?? '~90 m (3 arc-second)',
      period: 'Static DEM',
    },
    {
      name: a.spectral ? `${a.spectral.provider} (${a.spectral.dataset})` : 'Sentinel Hub Statistical API (Sentinel-2 L2A)',
      role: 'Optical vegetation & surface moisture context (NDVI, NDWI, NDMI)',
      resolution: a.spectral?.spatialSupport ?? '10–20 m optical',
      period: a.spectral ? `Scene ${a.spectral.day}` : `Unavailable (${a.spectralStatus})`,
    },
    {
      name: a.district.source,
      role: 'Historical district vulnerability & exposure baseline (separate from physical hazard)',
      resolution: 'ADM2 district level (30 Rwanda districts)',
      period: '2018 baseline (geoBoundaries 2012 CC BY 4.0)',
    },
  ];

  if (p) {
    dataSources.push(
      {
        name: 'Open-Meteo NWP 16-Day Forecast API',
        role: 'Short-term 7-day flood & 30-day drought forecast inputs',
        resolution: '~9–14 km NWP grid',
        period: `${p.flood.targetWindow.from} to ${p.flood.targetWindow.to} (7d) / 16d NWP`,
      },
      {
        name: 'Copernicus GloFAS v4 (via Open-Meteo Flood API)',
        role: 'Supplementary river discharge context (not calibrated into flood score)',
        resolution: '~5 km hydrological grid',
        period: `${p.flood.targetWindow.from} to ${p.flood.targetWindow.to}`,
      },
      {
        name: 'ECMWF SEAS5 51-Member Seasonal Ensemble (via Open-Meteo)',
        role: 'Supplementary Days +17..+30 rainfall outlook context',
        resolution: '~36 km seasonal ensemble grid',
        period: `${p.drought.targetWindow.from} to ${p.drought.targetWindow.to}`,
      }
    );
  }

  const contributingFactors: ReportFactor[] = [
    {
      hazard: 'flood',
      name: 'Observed peak daily rainfall (7-day window)',
      value: `${fmt(a.peak, ' mm/day')} (benchmark 50 mm/day)`,
      role: 'Current screen input',
      source: a.source,
    },
    {
      hazard: 'flood',
      name: 'Observed 7-day cumulative rainfall',
      value: `${fmt(a.rain7, ' mm')} (benchmark 100 mm; ${a.weekRainDays}/7 valid days)`,
      role: 'Current screen input',
      source: a.source,
    },
    {
      hazard: 'drought',
      name: 'Observed 30-day cumulative rainfall vs 1991–2020 normal',
      value: `${fmt(a.rain30, ' mm')} vs ${fmt(a.normal30, ' mm')} (${a.rainDays}/30 valid days)`,
      role: 'Current screen input',
      source: a.source,
    },
    {
      hazard: 'drought',
      name: 'Observed 30-day mean temperature anomaly',
      value: `${fmt(a.anomaly, ' °C')} (benchmark +3 °C; latest T2M ${fmt(a.temperature, ' °C')})`,
      role: 'Current screen input',
      source: a.source,
    },
  ];

  if (a.terrain) {
    contributingFactors.push({
      hazard: 'context',
      name: 'Local elevation & finite-difference slope',
      value: `${fmt(a.terrain.elevation, ' m', 0)} · slope ${fmt(a.terrain.slope, '°')}`,
      role: 'Current terrain context',
      source: `${a.terrain.provider} (${a.terrain.dataset})`,
    });
  }
  if (a.spectral) {
    contributingFactors.push({
      hazard: 'context',
      name: 'Optical spectral indices (NDVI / NDWI / NDMI)',
      value: `NDVI ${fmt(a.spectral.ndvi, '', 3)}, NDWI ${fmt(a.spectral.ndwi, '', 3)}, NDMI ${fmt(a.spectral.ndmi, '', 3)} (${a.spectral.day})`,
      role: 'Current optical context',
      source: `${a.spectral.provider} (${a.spectral.dataset})`,
    });
  }
  if (p) {
    for (const f of p.flood.contributingFactors) {
      contributingFactors.push({
        hazard: 'flood',
        name: f.name,
        value: f.value,
        role: f.role === 'calibrated_predictor' ? '7d flood calibrated predictor' : '7d flood supplementary context',
        source: f.source,
      });
    }
    for (const f of p.drought.contributingFactors) {
      contributingFactors.push({
        hazard: 'drought',
        name: f.name,
        value: f.value,
        role: f.role === 'calibrated_predictor' ? '30d drought calibrated predictor' : '30d drought supplementary context',
        source: f.source,
      });
    }
  }

  const cmp = buildCurrentVsFutureComparison(a, p);
  const limitations: string[] = [
    `Current assessment (${a.method}) uses provisional, unvalidated screening benchmarks on ${a.resolution}; missing or stale (> ${a.maxLagDays} days) inputs return null rather than low risk.`,
    'Historical district exposure and vulnerability (REMA 2018 Table 3.12) represent 2018 household-survey baselines and are separate from physical hazard.',
    ...(p ? p.flood.limitations.slice(0, 2) : []),
    ...(p ? p.drought.limitations.slice(0, 2) : []),
    'ISI App is an academic REMA case study — not an operational REMA system, official Meteo Rwanda forecast, or disaster warning authority.',
  ];

  return {
    location: `${a.district.name} (${a.lat.toFixed(4)}, ${a.lon.toFixed(4)})`,
    district: a.district.name,
    province,
    coordinates: { lat: a.lat, lon: a.lon },
    hazardScope: 'combined',
    floodRisk: a.flood,
    droughtRisk: a.drought,
    assessmentMethod: a.method,
    timestamp: a.generatedAt,
    timeRange: observedWindow,
    dataSources,
    contributingFactors,
    comparison: [
      {
        hazard: 'flood',
        currentScore: cmp.flood.currentScore,
        futureScore: cmp.flood.futureScore,
        deltaPoints: cmp.flood.deltaPoints,
        direction: cmp.flood.direction,
        horizonDays: 7,
        interpretation: cmp.flood.interpretation,
      },
      {
        hazard: 'drought',
        currentScore: cmp.drought.currentScore,
        futureScore: cmp.drought.futureScore,
        deltaPoints: cmp.drought.deltaPoints,
        direction: cmp.drought.direction,
        horizonDays: 30,
        interpretation: cmp.drought.interpretation,
      },
    ],
    vulnerabilityContext: {
      district: a.district.name,
      province,
      exposure: a.district.exposure,
      vulnerability: a.district.vulnerability,
      year: a.district.year,
      source: a.district.source,
      boundaryAttribution: a.district.boundaryAttribution,
      note: a.district.note,
    },
    limitations,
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
    analysisId: (a as (LocationAssessment & { analysisId?: number | null }) | undefined)?.analysisId ?? null,
    analysisType: 'assessment',
    method: a?.method,
    dataFreshnessAsOf: a?.asOf ?? null,
    isStale: a?.isStale ?? false,
    district: a?.district.name ?? null,
    locationLabel: a?.district.name ? `${a.district.name} District` : undefined,
    sourceSummary: a ? `${a.source} (${a.resolution})` : null,
    enabled: actions && a?.flood != null && a?.drought != null && !a.isStale,
  });

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <CardTitle className="text-base">Current environmental hazard screening</CardTitle>
          <Badge variant="outline" className="text-[10px] font-mono">
            analysisType: assessment
          </Badge>
        </div>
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
