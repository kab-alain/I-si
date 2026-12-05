import { escapeHtml } from '@/lib/utils/escape-html';

/**
 * Climate Risk Report Export — CSV and PDF (no external dependencies).
 * Clearly separates Current Environmental Assessment (`analysisType: assessment`)
 * from Experimental Future Predictions (`analysisType: prediction`, 7d flood & 30d drought).
 */

export interface AlertRow {
  kind: string;
  severity: string;
  date: string;
  description?: string;
}

export interface ReportPredictionSection {
  generatedAt: string;
  flood7d?: {
    score: number | null;
    classification: string;
    targetWindow: string;
    method: string;
    summary: string;
  };
  drought30d?: {
    score: number | null;
    cumulative60dScore?: number | null;
    classification: string;
    targetWindow: string;
    method: string;
    summary: string;
  };
}

export interface ReportData {
  location: string;
  floodRisk: number | null; // 0-1 or 0-100 (current assessment)
  droughtRisk: number | null; // 0-1 or 0-100 (current assessment)
  assessment: string;
  timestamp: string;
  timeRange?: string;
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

/**
 * Pure CSV builder (exported for deterministic testing and browser download).
 */
export function buildReportCSV(data: ReportData): string {
  const lines: string[] = [];

  // Section 1: Current Assessment (analysisType: assessment)
  lines.push([
    'Analysis type',
    'Location',
    'Observed window',
    'Current flood screen',
    'Current drought screen',
    'Assessment summary',
    'Generated at',
  ].join(','));
  lines.push([
    'assessment',
    data.location,
    data.timeRange ?? 'Unavailable',
    formatScore(data.floodRisk),
    formatScore(data.droughtRisk),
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

  if (data.alerts?.length) {
    lines.push('', 'Environmental indicator,Severity,Date,Description');
    for (const alert of data.alerts) {
      lines.push([alert.kind, alert.severity, alert.date, alert.description ?? ''].map(csvCell).join(','));
    }
  }

  return lines.join('\n');
}

/**
 * Pure HTML builder for printable PDF report (exported for testing and download).
 */
export function buildReportHTML(data: ReportData): string {
  const floodPct = asPercent(data.floodRisk);
  const droughtPct = asPercent(data.droughtRisk);

  const alertsHtml = (data.alerts && data.alerts.length > 0)
    ? `
      <h2 class="section-title">Recorded Indicator Events</h2>
      <table class="alerts-table">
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

  const predictionHtml = data.prediction
    ? `
      <h2 class="section-title">Section 2 — Experimental Future Risk Predictions (analysisType: prediction)</h2>
      <div class="risk-grid">
        <div class="risk-card">
          <label>7-Day Flood Prediction (${escapeHtml(data.prediction.flood7d?.method ?? 'ISI-flood-predict-7d-v1')})</label>
          <p class="sub">Target window: ${escapeHtml(data.prediction.flood7d?.targetWindow ?? 'Unavailable')}</p>
          <div class="risk-row">
            <div class="risk-bar-bg">
              <div class="risk-bar-fill" style="width:${asPercent(data.prediction.flood7d?.score) ?? 0}%;background:${riskColor(asPercent(data.prediction.flood7d?.score))};"></div>
            </div>
            <span class="risk-pct" style="color:${riskColor(asPercent(data.prediction.flood7d?.score))};">${formatScore(data.prediction.flood7d?.score)}</span>
          </div>
          <p class="note">${escapeHtml(data.prediction.flood7d?.summary ?? 'Unavailable')}</p>
        </div>
        <div class="risk-card">
          <label>30-Day Drought Prediction (${escapeHtml(data.prediction.drought30d?.method ?? 'ISI-drought-predict-30d-v1')})</label>
          <p class="sub">Target window: ${escapeHtml(data.prediction.drought30d?.targetWindow ?? 'Unavailable')}</p>
          <div class="risk-row">
            <div class="risk-bar-bg">
              <div class="risk-bar-fill" style="width:${asPercent(data.prediction.drought30d?.score) ?? 0}%;background:${riskColor(asPercent(data.prediction.drought30d?.score))};"></div>
            </div>
            <span class="risk-pct" style="color:${riskColor(asPercent(data.prediction.drought30d?.score))};">${formatScore(data.prediction.drought30d?.score)}</span>
          </div>
          <p class="note">${escapeHtml(data.prediction.drought30d?.summary ?? 'Unavailable')}</p>
        </div>
      </div>`
    : `<div class="prediction-box"><label>Section 2 — Experimental Future Predictions</label><p>No future prediction result is attached to this current assessment report.</p></div>`;

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Climate Risk Report — ${escapeHtml(data.location)}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: 'Segoe UI', Arial, sans-serif; color: #1a1a2e; background: #fff; padding: 32px 40px; font-size: 13px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #4f46e5; padding-bottom: 16px; margin-bottom: 24px; }
    .header-left h1 { font-size: 22px; font-weight: 700; color: #4f46e5; }
    .header-left .subtitle { color: #6b7280; font-size: 12px; margin-top: 4px; }
    .header-right { text-align: right; font-size: 11px; color: #6b7280; line-height: 1.6; }
    .meta-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-bottom: 20px; }
    .meta-card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px 14px; }
    .meta-card label { font-size: 10px; font-weight: 600; color: #64748b; text-transform: uppercase; }
    .meta-card .value { font-size: 14px; font-weight: 700; color: #1e293b; margin-top: 4px; }
    .risk-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 20px; }
    .risk-card { border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px 16px; }
    .risk-card label { font-size: 11px; font-weight: 600; color: #475569; text-transform: uppercase; display: block; }
    .risk-card .sub { font-size: 11px; color: #64748b; margin-top: 2px; }
    .risk-card .note { font-size: 11px; color: #334155; margin-top: 8px; line-height: 1.4; }
    .risk-row { display: flex; align-items: center; gap: 10px; margin-top: 8px; }
    .risk-bar-bg { flex: 1; height: 10px; background: #e2e8f0; border-radius: 99px; overflow: hidden; }
    .risk-bar-fill { height: 100%; border-radius: 99px; }
    .risk-pct { font-size: 14px; font-weight: 700; min-width: 70px; text-align: right; }
    .prediction-box { background: #eef2ff; border-left: 4px solid #4f46e5; border-radius: 0 8px 8px 0; padding: 12px 16px; margin-bottom: 20px; }
    .prediction-box label { font-size: 10px; font-weight: 700; color: #4f46e5; text-transform: uppercase; }
    .prediction-box p { margin-top: 4px; color: #1e293b; line-height: 1.45; }
    .section-title { font-size: 13px; font-weight: 700; color: #1e293b; margin: 16px 0 10px; padding-bottom: 6px; border-bottom: 1px solid #e2e8f0; }
    .alerts-table { width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 24px; }
    .alerts-table thead tr { background: #4f46e5; color: #fff; }
    .alerts-table th, .alerts-table td { padding: 8px 12px; border-bottom: 1px solid #f1f5f9; }
    .center { text-align: center; }
    .mono { font-family: monospace; font-size: 11px; }
    .badge { display: inline-block; padding: 2px 10px; border-radius: 99px; font-size: 11px; font-weight: 600; }
    .no-alerts { background: #f8fafc; border: 1px dashed #cbd5e1; border-radius: 8px; padding: 16px; text-align: center; color: #64748b; font-style: italic; margin-bottom: 20px; }
    .footer { border-top: 1px solid #e2e8f0; padding-top: 12px; display: flex; justify-content: space-between; font-size: 10px; color: #64748b; }
    @media print { body { padding: 16px 20px; } }
  </style>
</head>
<body>
  <div class="header">
    <div class="header-left">
      <h1>Climate Risk Report</h1>
      <div class="subtitle">Climate Risk Prediction and Visualization Platform (ISI App) · REMA Case Study</div>
    </div>
    <div class="header-right">
      <div><strong>Generated:</strong> ${escapeHtml(new Date(data.timestamp).toLocaleString())}</div>
      <div><strong>Notice:</strong> Research screening &amp; experimental forecasts — not official Meteo Rwanda forecasts</div>
    </div>
  </div>

  <div class="meta-grid">
    <div class="meta-card">
      <label>Location</label>
      <div class="value">${escapeHtml(data.location)}</div>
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
  <div class="risk-grid">
    <div class="risk-card">
      <label>Current Flood Screen</label>
      <div class="risk-row">
        <div class="risk-bar-bg">
          <div class="risk-bar-fill" style="width:${floodPct ?? 0}%;background:${riskColor(floodPct)};"></div>
        </div>
        <span class="risk-pct" style="color:${riskColor(floodPct)};">${formatScore(data.floodRisk)}</span>
      </div>
    </div>
    <div class="risk-card">
      <label>Current Drought Screen</label>
      <div class="risk-row">
        <div class="risk-bar-bg">
          <div class="risk-bar-fill" style="width:${droughtPct ?? 0}%;background:${riskColor(droughtPct)};"></div>
        </div>
        <span class="risk-pct" style="color:${riskColor(droughtPct)};">${formatScore(data.droughtRisk)}</span>
      </div>
    </div>
  </div>

  <div class="prediction-box">
    <label>Assessment Details &amp; Historical REMA 2018 Context</label>
    <p>${escapeHtml(data.assessment)}</p>
  </div>

  ${predictionHtml}
  ${alertsHtml}

  <div class="footer">
    <span>© ${new Date().getFullYear()} Climate Risk Prediction and Visualization Platform · REMA case study.</span>
    <span>ISI App | Generated: ${escapeHtml(new Date(data.timestamp).toLocaleDateString())}</span>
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
