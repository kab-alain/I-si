/**
 * Live 30-District National Climate Risk Scanner & Snapshot Persistence (Modules 4 & 6).
 *
 * Scans all 30 Rwanda ADM2 districts in controlled batches, computes live current flood/drought
 * assessments and 7d/30d predictions, persists the snapshot in PostgreSQL `system_settings`
 * (`national_risk_snapshot`), and automatically queues candidate alerts (`pending_review`) in
 * `risk_alerts` for any district exceeding configured Admin thresholds (preserving mandatory
 * Analyst approval before any public notification).
 */

import { query } from '../db/postgres';
import { RWANDA_DISTRICTS } from '../data/rwanda-districts';
import { readPowerAssessment } from '../data/current-assessment';
import { readNwpForecast } from '../data/forecast-inputs';
import { predictFlood7d, predictDrought30d } from '../data/predictive-workflows';
import { getSystemConfig } from '../db/settings-db';
import { evaluateRiskAlerts } from '../alerts/alert-engine';
import { saveAlert } from '../db/alerts-db';

const SNAPSHOT_KEY = 'national_risk_snapshot';

export interface NationalDistrictRiskEntry {
  district: string;
  province: string;
  lat: number;
  lon: number;
  asOf: string | null;
  isStale: boolean;
  currentFlood: number | null;       // 0..1
  currentDrought: number | null;     // 0..1
  predictedFlood7d: number | null;   // 0..1
  predictedDrought30d: number | null;// 0..1
  rain7dMm: number | null;
  rain30dMm: number | null;
  tempAnomalyC: number | null;
  rema2018Exposure: number;
  rema2018Vulnerability: number;
  status: 'ok' | 'stale' | 'unavailable';
}

export interface NationalRiskSnapshot {
  generatedAt: string;
  scannedBy: string;
  districtCount: number;
  validCount: number;
  staleCount: number;
  unavailableCount: number;
  highFloodCount: number;
  highDroughtCount: number;
  queuedAlertsCount: number;
  thresholdsUsed: { flood: number; drought: number };
  districts: NationalDistrictRiskEntry[];
}

export async function getLatestNationalRiskSnapshot(): Promise<NationalRiskSnapshot | null> {
  try {
    const res = await query(
      `SELECT value FROM system_settings WHERE setting_key = $1`,
      [SNAPSHOT_KEY]
    );
    if (res.rows.length === 0) return null;
    const raw = res.rows[0].value;
    const parsed = (typeof raw === 'string' ? JSON.parse(raw) : raw) as NationalRiskSnapshot;
    if (!parsed || !Array.isArray(parsed.districts)) return null;
    return parsed;
  } catch {
    return null;
  }
}

async function scanSingleDistrict(
  d: (typeof RWANDA_DISTRICTS)[number],
  now: Date
): Promise<{
  entry: NationalDistrictRiskEntry;
  assessment: Awaited<ReturnType<typeof readPowerAssessment>> | null;
}> {
  try {
    const [assessment, nwp] = await Promise.all([
      readPowerAssessment(d.lat, d.lon, now),
      readNwpForecast(d.lat, d.lon, now).catch(() => null),
    ]);

    const floodPred = predictFlood7d({
      assessment,
      nwp,
      glofas: null,
      terrain: null,
      spectral: null,
      spectralStatus: 'unconfigured',
      now,
    });
    const droughtPred = predictDrought30d({
      assessment,
      nwp,
      seasonal: null,
      spectral: null,
      spectralStatus: 'unconfigured',
      now,
    });

    const hasScores = assessment.flood !== null || assessment.drought !== null;
    const status: NationalDistrictRiskEntry['status'] = !hasScores
      ? 'unavailable'
      : assessment.isStale
        ? 'stale'
        : 'ok';

    return {
      assessment,
      entry: {
        district: d.name,
        province: d.province,
        lat: d.lat,
        lon: d.lon,
        asOf: assessment.asOf,
        isStale: assessment.isStale,
        currentFlood: assessment.flood,
        currentDrought: assessment.drought,
        predictedFlood7d: floodPred.score,
        predictedDrought30d: droughtPred.score,
        rain7dMm: assessment.rain7,
        rain30dMm: assessment.rain30,
        tempAnomalyC: assessment.anomaly,
        rema2018Exposure: d.rema2018.exposure,
        rema2018Vulnerability: d.rema2018.vulnerability,
        status,
      },
    };
  } catch {
    return {
      assessment: null,
      entry: {
        district: d.name,
        province: d.province,
        lat: d.lat,
        lon: d.lon,
        asOf: null,
        isStale: true,
        currentFlood: null,
        currentDrought: null,
        predictedFlood7d: null,
        predictedDrought30d: null,
        rain7dMm: null,
        rain30dMm: null,
        tempAnomalyC: null,
        rema2018Exposure: d.rema2018.exposure,
        rema2018Vulnerability: d.rema2018.vulnerability,
        status: 'unavailable',
      },
    };
  }
}

export async function runNationalRiskScan(actor: {
  id: string;
  email: string;
}): Promise<NationalRiskSnapshot> {
  const now = new Date();
  const config = await getSystemConfig();
  const districts: NationalDistrictRiskEntry[] = [];
  let queuedAlertsCount = 0;

  // Scan all 30 districts in batches of 5 to keep latency reasonable and respect upstream rate limits
  for (let i = 0; i < RWANDA_DISTRICTS.length; i += 5) {
    const batch = RWANDA_DISTRICTS.slice(i, i + 5);
    const settled = await Promise.all(batch.map((d) => scanSingleDistrict(d, now)));

    for (const item of settled) {
      districts.push(item.entry);

      if (item.assessment && !item.assessment.isStale) {
        const candidates = evaluateRiskAlerts(
          {
            analysisType: 'assessment',
            method: item.assessment.method,
            dataFreshnessAsOf: item.assessment.asOf,
            isStale: item.assessment.isStale,
            district: item.entry.district,
            lat: item.entry.lat,
            lon: item.entry.lon,
            locationLabel: `${item.entry.district} District (${item.entry.province})`,
            floodScore: item.entry.currentFlood,
            droughtScore: item.entry.currentDrought,
            sourceSummary: item.assessment.source,
            contributingFactors: [
              { name: '7-day rain total', value: `${item.entry.rain7dMm ?? 'N/A'} mm` },
              { name: '30-day rain total', value: `${item.entry.rain30dMm ?? 'N/A'} mm` },
              { name: 'Temperature anomaly', value: `${item.entry.tempAnomalyC ?? 'N/A'} °C` },
            ],
            limitations: [
              'Generated by 30-district national screening scan; requires authorized Analyst review before publication.',
            ],
            userEmail: actor.email,
          },
          config.thresholds
        );

        for (const candidate of candidates) {
          const saved = await saveAlert(candidate, actor.id);
          if (saved.created) queuedAlertsCount++;
        }
      }
    }
  }

  const snapshot: NationalRiskSnapshot = {
    generatedAt: now.toISOString(),
    scannedBy: actor.email,
    districtCount: districts.length,
    validCount: districts.filter((d) => d.status === 'ok').length,
    staleCount: districts.filter((d) => d.status === 'stale').length,
    unavailableCount: districts.filter((d) => d.status === 'unavailable').length,
    highFloodCount: districts.filter((d) => (d.currentFlood ?? 0) >= 0.65 || (d.predictedFlood7d ?? 0) >= 0.65).length,
    highDroughtCount: districts.filter((d) => (d.currentDrought ?? 0) >= 0.65 || (d.predictedDrought30d ?? 0) >= 0.65).length,
    queuedAlertsCount,
    thresholdsUsed: { ...config.thresholds },
    districts,
  };

  await query(
    `INSERT INTO system_settings (setting_key, value, updated_by, updated_by_email, updated_at)
     VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP)
     ON CONFLICT (setting_key) DO UPDATE SET
       value = EXCLUDED.value,
       updated_by = EXCLUDED.updated_by,
       updated_by_email = EXCLUDED.updated_by_email,
       updated_at = CURRENT_TIMESTAMP`,
    [SNAPSHOT_KEY, JSON.stringify(snapshot), actor.id, actor.email]
  );

  return snapshot;
}
