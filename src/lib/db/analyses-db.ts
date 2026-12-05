/**
 * PostgreSQL persistence for Environmental Assessments & Future Risk Predictions.
 *
 * Maps the Chapter 3 logical entities `environmental_data` (`analysis_type = 'assessment'`)
 * and `risk_predictions` (`analysis_type = 'prediction'`) onto the unified
 * `environmental_analyses` table with explicit `analysis_type`, `target_at`,
 * `horizon_days`, `source_summary`, `contributing_factors`, and `limitations`.
 */

import { query } from './postgres';
import type { LocationAssessment } from '@/lib/server/location-assessment';
import type { LocationPrediction } from '@/lib/server/location-prediction';

export interface StoredAnalysisRecord {
  id: number;
  analysisType: 'assessment' | 'prediction';
  hazardType: 'flood' | 'drought' | 'combined';
  method: string;
  status: string;
  district: string | null;
  lat: number;
  lon: number;
  generatedAt: string;
  observedFrom: string | null;
  observedTo: string | null;
  horizonDays: number | null;
  targetFrom: string | null;
  targetTo: string | null;
  targetAt: string | null;
  score: number | null;
  classification: string | null;
  sourceSummary: string | null;
  contributingFactors: unknown;
  limitations: unknown;
  createdBy: string | null;
}

function classifyAssessmentScore(score: number | null): string {
  if (score === null || !Number.isFinite(score)) return 'unavailable';
  if (score >= 0.75) return 'high';
  if (score >= 0.4) return 'moderate';
  return 'low';
}

/**
 * Persist a current environmental assessment (`analysis_type = 'assessment'`).
 * Returns the inserted record ID, or `null` if persistence is unavailable.
 */
export async function saveAssessmentRecord(
  assessment: LocationAssessment,
  userId?: string | null
): Promise<number | null> {
  try {
    const status = assessment.isStale
      ? 'stale'
      : assessment.flood !== null && assessment.drought !== null
        ? 'complete'
        : 'partial';

    const maxScore =
      assessment.flood !== null && assessment.drought !== null
        ? Math.max(assessment.flood, assessment.drought)
        : assessment.flood ?? assessment.drought;

    const sourceSummary = [
      assessment.source,
      assessment.terrain ? `${assessment.terrain.provider} (${assessment.terrain.dataset})` : null,
      assessment.spectral ? `${assessment.spectral.provider} (${assessment.spectral.dataset})` : null,
      assessment.district.source,
    ]
      .filter(Boolean)
      .join(' · ');

    const contributingFactors = [
      { name: 'Peak daily rain (7d)', value: `${assessment.peak ?? 'N/A'} mm/day`, source: assessment.source },
      { name: '7-day rainfall total', value: `${assessment.rain7 ?? 'N/A'} mm`, source: assessment.source },
      { name: '30-day rainfall total', value: `${assessment.rain30 ?? 'N/A'} mm`, source: assessment.source },
      { name: '1991–2020 30d reference', value: `${assessment.normal30 ?? 'N/A'} mm`, source: assessment.source },
      { name: '30-day temperature anomaly', value: `${assessment.anomaly ?? 'N/A'} °C`, source: assessment.source },
    ];

    const limitations = [
      `Provisional unvalidated screen (${assessment.method}) on ${assessment.resolution}.`,
      ...(assessment.missingInputs.length > 0
        ? [`Missing inputs: ${assessment.missingInputs.join('; ')}`]
        : []),
      'Historical REMA 2018 Table 3.12 district vulnerability is stored separately from physical hazard.',
    ];

    const res = await query(
      `INSERT INTO environmental_analyses (
         analysis_type, hazard_type, method, status, district, lat, lon,
         generated_at, observed_from, observed_to, horizon_days,
         target_from, target_to, target_at, score, classification,
         source_summary, contributing_factors, limitations, created_by, payload
       )
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21)
       RETURNING id`,
      [
        'assessment',
        'combined',
        assessment.method,
        status,
        assessment.district.name,
        assessment.lat,
        assessment.lon,
        assessment.generatedAt,
        assessment.from,
        assessment.asOf,
        null,
        null,
        null,
        null,
        maxScore,
        classifyAssessmentScore(maxScore),
        sourceSummary,
        JSON.stringify(contributingFactors),
        JSON.stringify(limitations),
        userId ?? null,
        JSON.stringify(assessment),
      ]
    );

    const id = Number(res.rows[0]?.id);
    return Number.isFinite(id) ? id : null;
  } catch (err) {
    console.warn('[analyses-db] Failed to persist assessment record:', err instanceof Error ? err.message : err);
    return null;
  }
}

/**
 * Persist distinct 7-day flood and 30-day drought prediction records (`analysis_type = 'prediction'`).
 * Returns `{ floodAnalysisId, droughtAnalysisId }` (each nullable on DB error).
 */
export async function savePredictionRecords(
  prediction: LocationPrediction,
  userId?: string | null
): Promise<{ floodAnalysisId: number | null; droughtAnalysisId: number | null }> {
  let floodAnalysisId: number | null = null;
  let droughtAnalysisId: number | null = null;

  try {
    const f = prediction.flood;
    const floodRes = await query(
      `INSERT INTO environmental_analyses (
         analysis_type, hazard_type, method, status, district, lat, lon,
         generated_at, observed_from, observed_to, horizon_days,
         target_from, target_to, target_at, score, classification,
         source_summary, contributing_factors, limitations, created_by, payload
       )
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21)
       RETURNING id`,
      [
        'prediction',
        'flood',
        f.method,
        f.score !== null ? 'experimental' : 'unavailable',
        prediction.district.name,
        prediction.lat,
        prediction.lon,
        prediction.generatedAt,
        null,
        null,
        f.horizonDays,
        f.targetWindow.from,
        f.targetWindow.to,
        `${f.targetWindow.to}T23:59:59.000Z`,
        f.score,
        f.classification,
        'Open-Meteo NWP 7-day forecast · NASA POWER antecedent rainfall · 1991–2020 climatology · GloFAS v4 context',
        JSON.stringify(f.contributingFactors),
        JSON.stringify(f.limitations),
        userId ?? null,
        JSON.stringify(f),
      ]
    );
    const fid = Number(floodRes.rows[0]?.id);
    floodAnalysisId = Number.isFinite(fid) ? fid : null;
  } catch (err) {
    console.warn('[analyses-db] Failed to persist flood prediction:', err instanceof Error ? err.message : err);
  }

  try {
    const d = prediction.drought;
    const droughtRes = await query(
      `INSERT INTO environmental_analyses (
         analysis_type, hazard_type, method, status, district, lat, lon,
         generated_at, observed_from, observed_to, horizon_days,
         target_from, target_to, target_at, score, classification,
         source_summary, contributing_factors, limitations, created_by, payload
       )
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21)
       RETURNING id`,
      [
        'prediction',
        'drought',
        d.method,
        d.score !== null ? 'experimental' : 'unavailable',
        prediction.district.name,
        prediction.lat,
        prediction.lon,
        prediction.generatedAt,
        null,
        null,
        d.horizonDays,
        d.targetWindow.from,
        d.targetWindow.to,
        `${d.targetWindow.to}T23:59:59.000Z`,
        d.score,
        d.classification,
        'NASA POWER 30d antecedent state · Open-Meteo 7d/16d NWP · 1991–2020 climatology · ECMWF SEAS5 context',
        JSON.stringify(d.contributingFactors),
        JSON.stringify(d.limitations),
        userId ?? null,
        JSON.stringify(d),
      ]
    );
    const did = Number(droughtRes.rows[0]?.id);
    droughtAnalysisId = Number.isFinite(did) ? did : null;
  } catch (err) {
    console.warn('[analyses-db] Failed to persist drought prediction:', err instanceof Error ? err.message : err);
  }

  return { floodAnalysisId, droughtAnalysisId };
}

export async function getRecentAnalyses(options?: {
  analysisType?: 'assessment' | 'prediction';
  district?: string;
  limit?: number;
}): Promise<StoredAnalysisRecord[]> {
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (options?.analysisType) {
    params.push(options.analysisType);
    conditions.push(`analysis_type = $${params.length}`);
  }
  if (options?.district) {
    params.push(options.district);
    conditions.push(`district = $${params.length}`);
  }

  const limit = Math.max(1, Math.min(200, options?.limit ?? 50));
  params.push(limit);

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const res = await query(
    `SELECT id, analysis_type AS "analysisType", hazard_type AS "hazardType", method, status,
            district, lat, lon, generated_at AS "generatedAt",
            observed_from AS "observedFrom", observed_to AS "observedTo",
            horizon_days AS "horizonDays", target_from AS "targetFrom",
            target_to AS "targetTo", target_at AS "targetAt",
            score, classification, source_summary AS "sourceSummary",
            contributing_factors AS "contributingFactors", limitations,
            created_by AS "createdBy"
     FROM environmental_analyses
     ${where}
     ORDER BY generated_at DESC
     LIMIT $${params.length}`,
    params
  );

  return res.rows.map((row) => ({
    ...row,
    id: Number(row.id),
    lat: Number(row.lat),
    lon: Number(row.lon),
    score: row.score === null ? null : Number(row.score),
    generatedAt: row.generatedAt ? new Date(row.generatedAt).toISOString() : new Date().toISOString(),
    targetAt: row.targetAt ? new Date(row.targetAt).toISOString() : null,
  }));
}
