/**
 * PostgreSQL persistence for Admin System Configuration & Authorized Data-Source Settings.
 */

import { query } from './postgres';
import { DEFAULT_ALERT_THRESHOLDS, type AlertThresholds } from '@/lib/types/alerts';

export interface AuthorizedDataSourceSetting {
  id: string;
  name: string;
  enabled: boolean;
  role: string;
  resolution: string;
  license: string;
}

export interface SystemConfig {
  thresholds: AlertThresholds;
  maxDataLagDays: number;
  notificationRadiusKm: number;
  requireAnalystApproval: boolean;
  authorizedDataSources: AuthorizedDataSourceSetting[];
  updatedByEmail?: string | null;
  updatedAt?: string | null;
}

export const DEFAULT_SYSTEM_CONFIG: SystemConfig = {
  thresholds: { ...DEFAULT_ALERT_THRESHOLDS },
  maxDataLagDays: 10,
  notificationRadiusKm: 35,
  requireAnalystApproval: true,
  authorizedDataSources: [
    {
      id: 'nasa_power',
      name: 'NASA POWER Daily & 1991–2020 Climatology',
      enabled: true,
      role: 'Current meteorological observations & historical series',
      resolution: '0.5° lat × 0.625° lon (~55 × 69 km)',
      license: 'NASA Open Data',
    },
    {
      id: 'open_meteo_elevation',
      name: 'Open-Meteo Elevation (Copernicus DEM GLO-90)',
      enabled: true,
      role: 'Point elevation and local slope/aspect terrain context',
      resolution: '~90 m (3 arc-second)',
      license: 'CC BY 4.0 non-commercial',
    },
    {
      id: 'open_meteo_forecast',
      name: 'Open-Meteo 16-Day NWP Forecast, GloFAS v4 & ECMWF SEAS5',
      enabled: true,
      role: '7-day flood & 30-day drought experimental prediction inputs',
      resolution: '~9–14 km NWP / ~5 km GloFAS / ~36 km SEAS5',
      license: 'CC BY 4.0 non-commercial',
    },
    {
      id: 'sentinel_hub',
      name: 'Sentinel Hub Statistical API (Sentinel-2 L2A)',
      enabled: true,
      role: 'Quality-screened NDVI, NDWI, NDMI optical context',
      resolution: '10–20 m optical (0.004° box)',
      license: 'Copernicus Sentinel Data (OAuth required)',
    },
    {
      id: 'rema_2018_adm2',
      name: 'REMA (2018) Table 3.12 + geoBoundaries RWA ADM2',
      enabled: true,
      role: 'Historical district vulnerability baseline & ADM2 polygons',
      resolution: '30 ADM2 districts (2012 boundaries)',
      license: 'Open Data Rwanda / CC BY 4.0 + REMA 2018',
    },
  ],
};

const SETTING_KEY = 'platform_config';

export async function getSystemConfig(): Promise<SystemConfig> {
  try {
    const res = await query(
      `SELECT value, updated_by_email, updated_at
       FROM system_settings
       WHERE setting_key = $1`,
      [SETTING_KEY]
    );
    if (res.rows.length === 0) return DEFAULT_SYSTEM_CONFIG;

    const row = res.rows[0];
    const stored = typeof row.value === 'string' ? JSON.parse(row.value) : row.value;
    return {
      ...DEFAULT_SYSTEM_CONFIG,
      ...stored,
      thresholds: {
        ...DEFAULT_SYSTEM_CONFIG.thresholds,
        ...(stored?.thresholds ?? {}),
      },
      // Analyst approval before public notification is a mandatory governance invariant
      requireAnalystApproval: true,
      authorizedDataSources:
        Array.isArray(stored?.authorizedDataSources) && stored.authorizedDataSources.length > 0
          ? stored.authorizedDataSources
          : DEFAULT_SYSTEM_CONFIG.authorizedDataSources,
      updatedByEmail: row.updated_by_email ?? null,
      updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : null,
    };
  } catch {
    return DEFAULT_SYSTEM_CONFIG;
  }
}

export async function updateSystemConfig(
  patch: Partial<Pick<SystemConfig, 'thresholds' | 'maxDataLagDays' | 'notificationRadiusKm' | 'authorizedDataSources'>>,
  adminUser: { id: string; email: string }
): Promise<SystemConfig> {
  const current = await getSystemConfig();
  const next: SystemConfig = {
    ...current,
    thresholds: {
      flood: patch.thresholds?.flood ?? current.thresholds.flood,
      drought: patch.thresholds?.drought ?? current.thresholds.drought,
    },
    maxDataLagDays: patch.maxDataLagDays ?? current.maxDataLagDays,
    notificationRadiusKm: patch.notificationRadiusKm ?? current.notificationRadiusKm,
    requireAnalystApproval: true,
    authorizedDataSources: patch.authorizedDataSources ?? current.authorizedDataSources,
  };

  const res = await query(
    `INSERT INTO system_settings (setting_key, value, updated_by, updated_by_email, updated_at)
     VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP)
     ON CONFLICT (setting_key) DO UPDATE SET
       value = EXCLUDED.value,
       updated_by = EXCLUDED.updated_by,
       updated_by_email = EXCLUDED.updated_by_email,
       updated_at = CURRENT_TIMESTAMP
     RETURNING updated_by_email, updated_at`,
    [SETTING_KEY, JSON.stringify(next), adminUser.id, adminUser.email]
  );

  return {
    ...next,
    updatedByEmail: res.rows[0]?.updated_by_email ?? adminUser.email,
    updatedAt: res.rows[0]?.updated_at ? new Date(res.rows[0].updated_at).toISOString() : new Date().toISOString(),
  };
}
