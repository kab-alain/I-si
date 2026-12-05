import { escapeHtml } from '@/lib/utils/escape-html';

/**
 * Analytical Climate Risk Report Export — CSV, Printable PDF/HTML, and JSON.
 *
 * Clearly separates the five analytical categories required by FR09/FR10:
 *  1. Historical environmental observations & current conditions
 *  2. Current climate risk assessment (`analysisType: assessment`, ISI-hazard-screen-v1)
 *  3. Experimental future climate risk predictions (`analysisType: prediction`, 7d flood & 30d drought)
 *  4. Side-by-side Current vs Future risk change comparison
 *  5. Dated historical vulnerability context (REMA 2018 Table 3.12)
 */

export type ReportHazardScope = 'combined' | 'flood' | 'drought';

export interface AlertRow {
  kind: string;
  severity: string;
  date: string;
  description?: string;
}

export interface ReportDataSource {
  name: string;
  role: string;
  resolution: string;
  period?: string;
}

export interface ReportFactor {
  hazard: 'flood' | 'drought' | 'context';
  name: string;
  value: string;
  role: string;
  source: string;
}

export interface ReportVulnerabilityContext {
  district: string;
  province?: string;
  exposure: number;
  vulnerability: number;
  year: number;
  source: string;
  boundaryAttribution?: string;
  note: string;
}

export interface ReportComparisonRow {
  hazard: 'flood' | 'drought';
  currentScore: number | null;
  futureScore: number | null;
  deltaPoints: number | null;
  direction: string;
  horizonDays: number;
  interpretation: string;
}

export interface ReportPredictionSection {
  generatedAt: string;
  flood7d?: {
    score: number | null;
    classification: string;
    targetWindow: string;
    method: string;
    equation?: string;
    evaluationSummary?: string;
    summary: string;
  };
  drought30d?: {
    score: number | null;
    cumulative60dScore?: number | null;
    cumulative60dWindow?: string;
    classification: string;
    targetWindow: string;
    method: string;
    equation?: string;
    evaluationSummary?: string;
    summary: string;
  };
}

export interface ReportData {
  location: string;
  district?: string;
  province?: string;
  coordinates?: { lat: number; lon: number };
  hazardScope?: ReportHazardScope;
  floodRisk: number | null; // 0-1 or 0-100 (current assessment)
  droughtRisk: number | null; // 0-1 or 0-100 (current assessment)
  assessment: string;
  assessmentMethod?: string;
  timestamp: string;
  timeRange?: string;
  dataSources?: ReportDataSource[];
  contributingFactors?: ReportFactor[];
  comparison?: ReportComparisonRow[];
  vulnerabilityContext?: ReportVulnerabilityContext;
  limitations?: string[];
  alerts?: AlertRow[];
  prediction?: ReportPredictionSection;
}

function asPercent(score: number | null | undefined): number | null {
  if (score == null || !Number.isFinite(score)) return null;
  return score <= 1 ? score * 100 : score;
}

function formatScore(score: number | null | undefined): string {
  const value = asPercent(score);
  return value === null ? 'Unavailable' : value.toFixed(1) + ' / 100';
}

function csvCell(value: string): string {
  const safe = /^[\s]*[=+@-]/.test(value) ? "'" + value : value;
  return '"' + safe.replaceAll('"', '""') + '"';
}

function severityColor(severity: string): string {
  switch (severity.toLowerCase()) {
    case 'extreme': return '#dc2626';
    case 'high':    return '#ea580c';
    case 'moderate':return '#d97706';
    default:        return '#16a34a';
  }
}

function severityBg(severity: string): string {
  switch (severity.toLowerCase()) {
    case 'extreme': return '#fef2f2';
    case 'high':    return '#fff7ed';
    case 'moderate':return '#fffbeb';
    default:        return '#f0fdf4';
  }
}

function riskColor(pct: number | null): string {
  if (pct === null) return '#64748b';
  if (pct >= 70) return '#dc2626';
  if (pct >= 40) return '#d97706';
  return '#16a34a';
}

function includeFlood(scope?: ReportHazardScope): boolean {
  return !scope || scope === 'combined' || scope === 'flood';
}

function includeDrought(scope?: ReportHazardScope): boolean {
  return !scope || scope === 'combined' || scope === 'drought';
}

function scopeLabel(scope?: ReportHazardScope): string {
  if (scope === 'flood') return 'Flood Hazard Only';
  if (scope === 'drought') return 'Drought Hazard Only';
  return 'Combined (Flood & Drought)';
}

const DEFAULT_LIMITATIONS: readonly string[] = [
  'Current climate risk scores (ISI-hazard-screen-v1) are provisional, unvalidated physical screens based on NASA POWER 0.5° × 0.625° gridded meteorological estimates; null values indicate missing or stale inputs and are never treated as low risk.',
  'Future risk predictions (ISI-flood-predict-7d-v1 and ISI-drought-predict-30d-v1) are experimental Ridge-calibrated research models with hazard-specific horizons (7-day flood, 30-day drought). They are not operational hydrological flood-inundation models or official Meteo Rwanda forecasts.',
  'REMA (2018) Table 3.12 district exposure and vulnerability values represent historical administrative survey baselines and are kept strictly separate from physical hazard scores.',
  'ISI App is an academic research case study aligned with REMA. Consult Meteo Rwanda for official weather forecasts and competent national authorities for warnings or emergency directives.',
];

/**
 * Pure CSV builder (exported for deterministic testing and browser download).
 */
export function buildReportCSV(data: ReportData): string {
  const scope = data.hazardScope ?? 'combined';
  const lines: string[] = [];

  // Section 1: Current Assessment (analysisType: assessment)
  lines.push([
    'Analysis type',
    'Location',
    'Province',
    'Hazard scope',
    'Observed window',
    'Method',
    'Current flood screen',
    'Current drought screen',
    'Assessment summary',
    'Generated at',
  ].join(','));
  lines.push([
    'assessment',
    data.location,
    data.province ?? 'Rwanda',
    scope,
    data.timeRange ?? 'Unavailable',
    data.assessmentMethod ?? 'ISI-hazard-screen-v1',
    includeFlood(scope) ? formatScore(data.floodRisk) : 'Excluded by filter',
    includeDrought(scope) ? formatScore(data.droughtRisk) : 'Excluded by filter',
    data.assessment,
    data.timestamp,
  ].map(csvCell).join(','));

  // Section 2: Experimental Future Predictions (analysisType: prediction)
  lines.push('');
  lines.push([
    'Analysis type',
    'Hazard',
    'Horizon',
    'Target window',
    'Method',
    'Predicted score',
    'Classification',
    'Summary',
    'Generated at',
  ].join(','));

  if (includeFlood(scope)) {
    if (data.prediction?.flood7d) {
      const f = data.prediction.flood7d;
      lines.push([
        'prediction',
        'flood',
        '7 days',
        f.targetWindow,
        f.method,
        formatScore(f.score),
        f.classification,
        f.summary,
        data.prediction.generatedAt,
      ].map(csvCell).join(','));
    } else {
      lines.push([
        'prediction',
        'flood',
        '7 days',
        'N/A',
        'None attached',
        'Unavailable',
        'unavailable',
        'No future flood prediction attached to this report.',
        data.timestamp,
      ].map(csvCell).join(','));
    }
  }

  if (includeDrought(scope)) {
    if (data.prediction?.drought30d) {
      const d = data.prediction.drought30d;
      lines.push([
        'prediction',
        'drought',
        '30 days',
        d.targetWindow,
        d.method,
        formatScore(d.score),
        d.classification,
        d.summary,
        data.prediction.generatedAt,
      ].map(csvCell).join(','));
    } else {
      lines.push([
        'prediction',
        'drought',
        '30 days',
        'N/A',
        'None attached',
        'Unavailable',
        'unavailable',
        'No future drought prediction attached to this report.',
        data.timestamp,
      ].map(csvCell).join(','));
    }
  }

  // Section 3: Current vs Future Comparison
  if (data.comparison?.length) {
    const filteredComparison = data.comparison.filter(
      (c) => (c.hazard === 'flood' && includeFlood(scope)) || (c.hazard === 'drought' && includeDrought(scope))
    );
    if (filteredComparison.length > 0) {
      lines.push('', 'Comparison hazard,Horizon (days),Current score,Future score,Delta (pts),Direction,Interpretation');
      for (const row of filteredComparison) {
        lines.push([
          row.hazard,
          String(row.horizonDays),
          formatScore(row.currentScore),
          formatScore(row.futureScore),
          row.deltaPoints === null ? 'Unavailable' : `${row.deltaPoints >= 0 ? '+' : ''}${row.deltaPoints.toFixed(1)}`,
          row.direction,
          row.interpretation,
        ].map(csvCell).join(','));
      }
    }
  }

  // Section 4: Contributing Environmental Factors
  if (data.contributingFactors?.length) {
    const filteredFactors = data.contributingFactors.filter(
      (f) => f.hazard === 'context' || (f.hazard === 'flood' && includeFlood(scope)) || (f.hazard === 'drought' && includeDrought(scope))
    );
    if (filteredFactors.length > 0) {
      lines.push('', 'Factor category,Factor name,Value,Role,Data source');
      for (const f of filteredFactors) {
        lines.push([f.hazard, f.name, f.value, f.role, f.source].map(csvCell).join(','));
      }
    }
  }

  // Section 5: Data Sources & Spatial Resolutions
  if (data.dataSources?.length) {
    lines.push('', 'Data source,Analytical role,Spatial resolution,Coverage / period');
    for (const ds of data.dataSources) {
      lines.push([ds.name, ds.role, ds.resolution, ds.period ?? 'Current / static'].map(csvCell).join(','));
    }
  }

  // Section 6: Separate Historical Vulnerability Context (REMA 2018)
  if (data.vulnerabilityContext) {
    const v = data.vulnerabilityContext;
    lines.push('', 'Context type,District,Province,Baseline year,REMA exposure (0-1),REMA vulnerability (0-1),Source,Note');
    lines.push([
      'historical_district_baseline',
      v.district,
      v.province ?? 'Rwanda',
      String(v.year),
      v.exposure.toFixed(3),
      v.vulnerability.toFixed(3),
      v.source,
      v.note,
    ].map(csvCell).join(','));
  }

  // Section 7: Limitations
  const limitations = data.limitations?.length ? data.limitations : [...DEFAULT_LIMITATIONS];
  lines.push('', 'Limitations and institutional notice');
  for (const l of limitations) {
    lines.push(csvCell(l));
  }

  if (data.alerts?.length) {
    lines.push('', 'Environmental indicator,Severity,Date,Description');
    for (const alert of data.alerts) {
      lines.push([alert.kind, alert.severity, alert.date, alert.description ?? ''].map(csvCell).join(','));
    }
  }

  return lines.join('\n');
}

/**
 * Pure structured JSON analytical summary builder.
 */
export function buildReportJSON(data: ReportData): string {
  const scope = data.hazardScope ?? 'combined';
  const payload = {
    reportType: 'ISI Analytical Climate Risk Summary',
    institutionalContext:
      'Climate Risk Prediction and Visualization Platform (ISI App) — REMA Academic Case Study (non-operational)',
    generatedAt: data.timestamp,
    region: {
      label: data.location,
      district: data.district ?? null,
      province: data.province ?? null,
      coordinates: data.coordinates ?? null,
    },
    hazardScope: scope,
    currentAssessment: {
      analysisType: 'assessment',
      method: data.assessmentMethod ?? 'ISI-hazard-screen-v1',
      observedWindow: data.timeRange ?? 'Unavailable',
      floodScore: includeFlood(scope) ? data.floodRisk : null,
      droughtScore: includeDrought(scope) ? data.droughtRisk : null,
      summary: data.assessment,
    },
    futurePredictions: data.prediction
      ? {
          analysisType: 'prediction',
          generatedAt: data.prediction.generatedAt,
          flood7d: includeFlood(scope) ? data.prediction.flood7d ?? null : null,
          drought30d: includeDrought(scope) ? data.prediction.drought30d ?? null : null,
        }
      : null,
    currentVsFutureComparison: (data.comparison ?? []).filter(
      (c) => (c.hazard === 'flood' && includeFlood(scope)) || (c.hazard === 'drought' && includeDrought(scope))
    ),
    contributingFactors: (data.contributingFactors ?? []).filter(
      (f) => f.hazard === 'context' || (f.hazard === 'flood' && includeFlood(scope)) || (f.hazard === 'drought' && includeDrought(scope))
    ),
    dataSources: data.dataSources ?? [],
    historicalVulnerabilityContext: data.vulnerabilityContext ?? null,
    limitations: data.limitations?.length ? data.limitations : [...DEFAULT_LIMITATIONS],
    recordedIndicators: data.alerts ?? [],
  };
  return JSON.stringify(payload, null, 2);
}

/**
 * Pure HTML builder for printable PDF report (exported for testing and download).
 */
export function buildReportHTML(data: ReportData): string {
  const scope = data.hazardScope ?? 'combined';
  const floodPct = asPercent(data.floodRisk);
  const droughtPct = asPercent(data.droughtRisk);
  const limitations = data.limitations?.length ? data.limitations : [...DEFAULT_LIMITATIONS];

  const alertsHtml = (data.alerts && data.alerts.length > 0)
    ? `
      <h2 class="section-title">Recorded Indicator Events</h2>
      <table class="data-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Indicator</th>
            <th>Severity</th>
            <th>Date / Time</th>
            <th>Description</th>
          </tr>
        </thead>
        <tbody>
          ${data.alerts.map((a, i) => `
            <tr>
              <td class="center">${i + 1}</td>
              <td><strong>${escapeHtml(a.kind)}</strong></td>
              <td class="center">
                <span class="badge" style="background:${severityBg(a.severity)};color:${severityColor(a.severity)};">
                  ${escapeHtml(a.severity)}
                </span>
              </td>
              <td class="center mono">${escapeHtml(a.date)}</td>
              <td>${escapeHtml(a.description ?? '—')}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>`
    : `<div class="no-alerts">No specific indicator events recorded for this period.</div>`;

  const predictionCards: string[] = [];
  if (includeFlood(scope) && data.prediction?.flood7d) {
    const f = data.prediction.flood7d;
    const pct = asPercent(f.score);
    predictionCards.push(`
      <div class="risk-card">
        <label>7-Day Flood Prediction (${escapeHtml(f.method)})</label>
        <p class="sub">Horizon: 7 days · Target window: ${escapeHtml(f.targetWindow)}</p>
        <div class="risk-row">
          <div class="risk-bar-bg">
            <div class="risk-bar-fill" style="width:${pct ?? 0}%;background:${riskColor(pct)};"></div>
          </div>
          <span class="risk-pct" style="color:${riskColor(pct)};">${formatScore(f.score)}</span>
        </div>
        <p class="note">${escapeHtml(f.summary)}</p>
        ${f.equation ? `<p class="mono-note"><strong>Methodology:</strong> ${escapeHtml(f.equation)}</p>` : ''}
        ${f.evaluationSummary ? `<p class="mono-note"><strong>Chronological evaluation:</strong> ${escapeHtml(f.evaluationSummary)}</p>` : ''}
      </div>
    `);
  }
  if (includeDrought(scope) && data.prediction?.drought30d) {
    const d = data.prediction.drought30d;
    const pct = asPercent(d.score);
    predictionCards.push(`
      <div class="risk-card">
        <label>30-Day Drought Prediction (${escapeHtml(d.method)})</label>
        <p class="sub">Horizon: 30 days · Target window: ${escapeHtml(d.targetWindow)}</p>
        <div class="risk-row">
          <div class="risk-bar-bg">
            <div class="risk-bar-fill" style="width:${pct ?? 0}%;background:${riskColor(pct)};"></div>
          </div>
          <span class="risk-pct" style="color:${riskColor(pct)};">${formatScore(d.score)}</span>
        </div>
        ${d.cumulative60dScore != null ? `<p class="sub">60-day cumulative trajectory (${escapeHtml(d.cumulative60dWindow ?? 'ending Day +30')}): <strong>${formatScore(d.cumulative60dScore)}</strong></p>` : ''}
        <p class="note">${escapeHtml(d.summary)}</p>
        ${d.equation ? `<p class="mono-note"><strong>Methodology:</strong> ${escapeHtml(d.equation)}</p>` : ''}
        ${d.evaluationSummary ? `<p class="mono-note"><strong>Chronological evaluation:</strong> ${escapeHtml(d.evaluationSummary)}</p>` : ''}
      </div>
    `);
  }

  const predictionHtml = predictionCards.length > 0
    ? `
      <h2 class="section-title">Section 2 — Experimental Future Risk Predictions (analysisType: prediction)</h2>
      <p class="sub-lead">Prediction generated: ${escapeHtml(data.prediction!.generatedAt)} · Distinct from current assessment; hazard-specific horizons.</p>
      <div class="risk-grid">${predictionCards.join('')}</div>`
    : `<div class="prediction-box"><label>Section 2 — Experimental Future Predictions</label><p>No future prediction result is attached to this analytical report.</p></div>`;

  const comparisonRows = (data.comparison ?? []).filter(
    (c) => (c.hazard === 'flood' && includeFlood(scope)) || (c.hazard === 'drought' && includeDrought(scope))
  );
  const comparisonHtml = comparisonRows.length > 0
    ? `
      <h2 class="section-title">Section 3 — Current Assessment vs Future Risk Change Comparison</h2>
      <table class="data-table">
        <thead>
          <tr>
            <th>Hazard</th>
            <th>Horizon</th>
            <th>Current Assessment</th>
            <th>Experimental Future</th>
            <th>Change</th>
            <th>Interpretation</th>
          </tr>
        </thead>
        <tbody>
          ${comparisonRows.map((row) => `
            <tr>
              <td><strong class="cap">${escapeHtml(row.hazard)}</strong></td>
              <td class="center">${row.horizonDays} days</td>
              <td class="center mono">${escapeHtml(formatScore(row.currentScore))}</td>
              <td class="center mono">${escapeHtml(formatScore(row.futureScore))}</td>
              <td class="center mono">${escapeHtml(row.direction)}${row.deltaPoints !== null ? ` (${row.deltaPoints >= 0 ? '+' : ''}${row.deltaPoints.toFixed(1)} pts)` : ''}</td>
              <td>${escapeHtml(row.interpretation)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>`
    : '';

  const filteredFactors = (data.contributingFactors ?? []).filter(
    (f) => f.hazard === 'context' || (f.hazard === 'flood' && includeFlood(scope)) || (f.hazard === 'drought' && includeDrought(scope))
  );
  const factorsHtml = filteredFactors.length > 0
    ? `
      <h2 class="section-title">Section 4 — Contributing Environmental Factors</h2>
      <table class="data-table">
        <thead>
          <tr>
            <th>Category</th>
            <th>Indicator / Factor</th>
            <th>Observed / Forecast Value</th>
            <th>Role</th>
            <th>Source</th>
          </tr>
        </thead>
        <tbody>
          ${filteredFactors.map((f) => `
            <tr>
              <td class="cap">${escapeHtml(f.hazard)}</td>
              <td><strong>${escapeHtml(f.name)}</strong></td>
              <td class="mono">${escapeHtml(f.value)}</td>
              <td>${escapeHtml(f.role)}</td>
              <td>${escapeHtml(f.source)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>`
    : '';

  const sourcesHtml = data.dataSources?.length
    ? `
      <h2 class="section-title">Section 5 — Data Sources &amp; Spatial Resolutions</h2>
      <table class="data-table">
        <thead>
          <tr>
            <th>Provider / Dataset</th>
            <th>Analytical Role</th>
            <th>Spatial Resolution</th>
            <th>Temporal Coverage</th>
          </tr>
        </thead>
        <tbody>
          ${data.dataSources.map((ds) => `
            <tr>
              <td><strong>${escapeHtml(ds.name)}</strong></td>
              <td>${escapeHtml(ds.role)}</td>
              <td class="mono">${escapeHtml(ds.resolution)}</td>
              <td>${escapeHtml(ds.period ?? 'Current / static')}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>`
    : '';

  const vulnerabilityHtml = data.vulnerabilityContext
    ? `
      <div class="vuln-box">
        <label>Separate Historical Vulnerability Context — REMA (${data.vulnerabilityContext.year})</label>
        <p>
          <strong>${escapeHtml(data.vulnerabilityContext.district)} District</strong>
          ${data.vulnerabilityContext.province ? ` (${escapeHtml(data.vulnerabilityContext.province)})` : ''} ·
          Exposure Index: <strong>${data.vulnerabilityContext.exposure.toFixed(3)}</strong> ·
          Vulnerability Index: <strong>${data.vulnerabilityContext.vulnerability.toFixed(3)}</strong> (0–1 scale, ${data.vulnerabilityContext.year} baseline).
        </p>
        <p class="mono-note">Source: ${escapeHtml(data.vulnerabilityContext.source)}. ${escapeHtml(data.vulnerabilityContext.note)}</p>
        ${data.vulnerabilityContext.boundaryAttribution ? `<p class="mono-note">Boundaries: ${escapeHtml(data.vulnerabilityContext.boundaryAttribution)}</p>` : ''}
      </div>`
    : '';

  const assessmentCards: string[] = [];
  if (includeFlood(scope)) {
    assessmentCards.push(`
      <div class="risk-card">
        <label>Current Flood Screen (${escapeHtml(data.assessmentMethod ?? 'ISI-hazard-screen-v1')})</label>
        <p class="sub">Provisional 7-day physical rainfall screen (unvalidated)</p>
        <div class="risk-row">
          <div class="risk-bar-bg">
            <div class="risk-bar-fill" style="width:${floodPct ?? 0}%;background:${riskColor(floodPct)};"></div>
          </div>
          <span class="risk-pct" style="color:${riskColor(floodPct)};">${formatScore(data.floodRisk)}</span>
        </div>
      </div>`);
  }
  if (includeDrought(scope)) {
    assessmentCards.push(`
      <div class="risk-card">
        <label>Current Drought Screen (${escapeHtml(data.assessmentMethod ?? 'ISI-hazard-screen-v1')})</label>
        <p class="sub">Provisional 30-day rainfall deficit &amp; temperature anomaly screen</p>
        <div class="risk-row">
          <div class="risk-bar-bg">
            <div class="risk-bar-fill" style="width:${droughtPct ?? 0}%;background:${riskColor(droughtPct)};"></div>
          </div>
          <span class="risk-pct" style="color:${riskColor(droughtPct)};">${formatScore(data.droughtRisk)}</span>
        </div>
      </div>`);
  }

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Analytical Climate Risk Report — ${escapeHtml(data.location)}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: 'Segoe UI', Arial, sans-serif; color: #1a1a2e; background: #fff; padding: 28px 36px; font-size: 12.5px; line-height: 1.45; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #4f46e5; padding-bottom: 14px; margin-bottom: 20px; gap: 16px; }
    .header-left h1 { font-size: 21px; font-weight: 700; color: #4f46e5; }
    .header-left .subtitle { color: #475569; font-size: 11.5px; margin-top: 4px; }
    .header-right { text-align: right; font-size: 11px; color: #475569; line-height: 1.55; }
    .meta-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 18px; }
    .meta-card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 12px; }
    .meta-card label { font-size: 9.5px; font-weight: 700; color: #64748b; text-transform: uppercase; letter-spacing: 0.03em; }
    .meta-card .value { font-size: 13px; font-weight: 700; color: #0f172a; margin-top: 3px; }
    .risk-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 12px; margin-bottom: 16px; }
    .risk-card { border: 1px solid #e2e8f0; border-radius: 8px; padding: 13px 15px; }
    .risk-card label { font-size: 11px; font-weight: 700; color: #334155; text-transform: uppercase; display: block; }
    .risk-card .sub { font-size: 11px; color: #64748b; margin-top: 3px; }
    .risk-card .note { font-size: 11.5px; color: #1e293b; margin-top: 8px; }
    .mono-note { font-size: 10.5px; color: #475569; margin-top: 5px; font-family: Consolas, monospace; }
    .sub-lead { font-size: 11px; color: #64748b; margin-bottom: 10px; }
    .risk-row { display: flex; align-items: center; gap: 10px; margin-top: 8px; }
    .risk-bar-bg { flex: 1; height: 10px; background: #e2e8f0; border-radius: 99px; overflow: hidden; }
    .risk-bar-fill { height: 100%; border-radius: 99px; }
    .risk-pct { font-size: 13.5px; font-weight: 700; min-width: 72px; text-align: right; }
    .prediction-box { background: #eef2ff; border-left: 4px solid #4f46e5; border-radius: 0 8px 8px 0; padding: 11px 15px; margin-bottom: 16px; }
    .prediction-box label { font-size: 10px; font-weight: 700; color: #4f46e5; text-transform: uppercase; }
    .prediction-box p { margin-top: 4px; color: #1e293b; }
    .vuln-box { background: #fffbeb; border: 1px solid #fde68a; border-left: 4px solid #d97706; border-radius: 0 8px 8px 0; padding: 12px 15px; margin: 16px 0; }
    .vuln-box label { font-size: 10px; font-weight: 700; color: #b45309; text-transform: uppercase; display: block; margin-bottom: 4px; }
    .limits-box { background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; padding: 12px 16px; margin: 16px 0; }
    .limits-box h3 { font-size: 11.5px; font-weight: 700; color: #334155; text-transform: uppercase; margin-bottom: 6px; }
    .limits-box ul { padding-left: 18px; color: #475569; font-size: 11px; }
    .limits-box li { margin-bottom: 4px; }
    .section-title { font-size: 13px; font-weight: 700; color: #0f172a; margin: 18px 0 9px; padding-bottom: 5px; border-bottom: 1px solid #e2e8f0; }
    .data-table { width: 100%; border-collapse: collapse; font-size: 11.5px; margin-bottom: 16px; }
    .data-table thead tr { background: #312e81; color: #fff; }
    .data-table th, .data-table td { padding: 7px 10px; border-bottom: 1px solid #e2e8f0; text-align: left; vertical-align: top; }
    .center { text-align: center !important; }
    .cap { text-transform: capitalize; }
    .mono { font-family: Consolas, monospace; font-size: 11px; }
    .badge { display: inline-block; padding: 2px 9px; border-radius: 99px; font-size: 10.5px; font-weight: 600; }
    .no-alerts { background: #f8fafc; border: 1px dashed #cbd5e1; border-radius: 8px; padding: 12px; text-align: center; color: #64748b; font-style: italic; margin-bottom: 16px; }
    .footer { border-top: 1px solid #e2e8f0; padding-top: 10px; display: flex; justify-content: space-between; font-size: 10px; color: #64748b; }
    @media print { body { padding: 14px 18px; } .meta-grid { grid-template-columns: repeat(2, 1fr); } }
  </style>
</head>
<body>
  <div class="header">
    <div class="header-left">
      <h1>Analytical Climate Risk Report</h1>
      <div class="subtitle">Climate Risk Prediction and Visualization Platform (ISI App) · REMA Academic Case Study</div>
    </div>
    <div class="header-right">
      <div><strong>Generated:</strong> ${escapeHtml(new Date(data.timestamp).toLocaleString())}</div>
      <div><strong>Hazard Scope:</strong> ${escapeHtml(scopeLabel(scope))}</div>
      <div><strong>Notice:</strong> Research screening &amp; experimental forecasts — not official Meteo Rwanda forecasts</div>
    </div>
  </div>

  <div class="meta-grid">
    <div class="meta-card">
      <label>Selected Region</label>
      <div class="value">${escapeHtml(data.location)}</div>
    </div>
    <div class="meta-card">
      <label>Province / ADM2</label>
      <div class="value">${escapeHtml(data.province ? `${data.district ?? ''} · ${data.province}` : data.district ?? 'Rwanda')}</div>
    </div>
    <div class="meta-card">
      <label>Observed Window (Assessment)</label>
      <div class="value">${escapeHtml(data.timeRange ?? 'Unavailable')}</div>
    </div>
    <div class="meta-card">
      <label>Recorded Events</label>
      <div class="value">${data.alerts?.length ?? 0} event${(data.alerts?.length ?? 0) !== 1 ? 's' : ''}</div>
    </div>
  </div>

  <h2 class="section-title">Section 1 — Current Environmental Hazard Assessment (analysisType: assessment)</h2>
  <div class="risk-grid">${assessmentCards.join('')}</div>

  <div class="prediction-box">
    <label>Current Assessment Summary &amp; Methodology</label>
    <p>${escapeHtml(data.assessment)}</p>
  </div>

  ${predictionHtml}
  ${comparisonHtml}
  ${factorsHtml}
  ${sourcesHtml}
  ${vulnerabilityHtml}
  ${alertsHtml}

  <div class="limits-box">
    <h3>Methodology Limitations &amp; Institutional Disclaimer</h3>
    <ul>
      ${limitations.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}
    </ul>
  </div>

  <div class="footer">
    <span>© ${new Date().getFullYear()} Climate Risk Prediction and Visualization Platform (ISI App) · REMA academic case study.</span>
    <span>Generated: ${escapeHtml(new Date(data.timestamp).toLocaleDateString())}</span>
  </div>

  <script>window.onload = function() { window.print(); }</script>
</body>
</html>`;
}

export function exportReportCSV(data: ReportData): void {
  const csv = buildReportCSV(data);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  downloadBlob(blob, `climate-risk-report-${dateStamp()}.csv`);
}

export function exportReportJSON(data: ReportData): void {
  const json = buildReportJSON(data);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8;' });
  downloadBlob(blob, `climate-risk-report-${dateStamp()}.json`);
}

export function exportReportPDF(data: ReportData): void {
  const html = buildReportHTML(data);
  const win = window.open('', '_blank');
  if (win) {
    win.document.write(html);
    win.document.close();
  } else {
    const blob = new Blob([html], { type: 'text/html;charset=utf-8;' });
    downloadBlob(blob, `climate-risk-report-${dateStamp()}.html`);
  }
}

function dateStamp(): string {
  return new Date().toISOString().split('T')[0];
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function summarizeAssessment(floodRisk: number | null, droughtRisk: number | null): string {
  return 'Current flood screen: ' + formatScore(floodRisk) + '. Current drought screen: ' +
    formatScore(droughtRisk) + '. Provisional physical hazard screening only; null values indicate unavailable or incomplete observations.';
}
