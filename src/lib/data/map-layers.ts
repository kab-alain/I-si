/**
 * GIS Map Layer Registry — single source of truth for Mapbox controls,
 * map rendering, and legends.
 *
 * Every layer listed here is backed by actual data (Rwanda ADM2 GeoJSON,
 * REMA 2018 Table 3.12 historical indices, NASA GIBS WMTS/MVT, or configured
 * Sentinel Hub WMTS). Non-applicable layers (such as global coastal <10m LECZ)
 * and unimplemented placeholders are excluded.
 */

import type { GibsLayerKey } from '@/lib/api/nasa-gibs';

export type MapLayerCategory =
  | 'administrative'
  | 'vulnerability_context'
  | 'current_conditions'
  | 'historical_reference';

export interface MapLegendItem {
  color: string;
  label: string;
}

export interface MapLayerDefinition {
  id: string;
  name: string;
  category: MapLayerCategory;
  categoryLabel: string;
  provider: string;
  resolution: string;
  temporalCoverage: string;
  units: string;
  description: string;
  limitations: string;
  gibsKey?: GibsLayerKey;
  sentinelLayer?: 'ndvi' | 'moisture' | 'ndwi' | 'false-color';
  legendItems: MapLegendItem[];
}

export const MAP_LAYER_CATEGORY_ORDER: readonly MapLayerCategory[] = [
  'administrative',
  'vulnerability_context',
  'current_conditions',
  'historical_reference',
] as const;

export const MAP_LAYER_CATEGORY_META: Record<
  MapLayerCategory,
  { title: string; badge: string; description: string }
> = {
  administrative: {
    title: 'Administrative Boundaries',
    badge: 'ADM2 GeoJSON',
    description: 'Rwanda 30 districts (geoBoundaries 2012, CC BY 4.0)',
  },
  vulnerability_context: {
    title: 'Vulnerability Context (REMA 2018)',
    badge: 'Historical Baseline',
    description: 'Dated district indices — separate from current physical hazard and future predictions',
  },
  current_conditions: {
    title: 'Current Environmental Conditions',
    badge: 'Satellite Near-Real-Time',
    description: 'Recent satellite observations from NASA GIBS and configured Sentinel Hub layers',
  },
  historical_reference: {
    title: 'Static Surface Reference',
    badge: 'Static Reference',
    description: 'Permanent surface water mask (not active flood inundation)',
  },
};

export const MAP_LAYERS: readonly MapLayerDefinition[] = [
  // 1. Administrative Boundaries
  {
    id: 'rwanda-adm2-boundaries',
    name: 'Rwanda District Boundaries (ADM2)',
    category: 'administrative',
    categoryLabel: 'Administrative Boundaries',
    provider: 'Open Data Rwanda / geoBoundaries gbOpen',
    resolution: 'District polygons (30 ADM2 units)',
    temporalCoverage: '2012 administrative boundary representation',
    units: 'Administrative boundaries',
    description: 'Official 30-district boundary outlines and labels for geographic filtering and spatial context.',
    limitations: 'Simplified polygons for web GIS display (CC BY 4.0); not a cadastral survey.',
    legendItems: [
      { color: '#1e293b', label: 'District boundary (ADM2)' },
      { color: '#2563eb', label: 'Selected district highlight' },
    ],
  },

  // 2. Historical Vulnerability Context (REMA 2018 Table 3.12)
  {
    id: 'rema-2018-vulnerability',
    name: 'REMA 2018 Vulnerability Index (Historical)',
    category: 'vulnerability_context',
    categoryLabel: 'Vulnerability Context (REMA 2018)',
    provider: 'REMA (2018) Table 3.12',
    resolution: 'District level (30 ADM2 units)',
    temporalCoverage: '2018 historical baseline',
    units: '0–1 composite index (Rwanda range 0.444–0.566)',
    description: 'District-level household climate vulnerability index from REMA (2018) Table 3.12.',
    limitations: 'Dated 2018 administrative survey context only; distinct from current physical hazard or future predictions.',
    legendItems: [
      { color: '#fef3c7', label: 'Lower baseline (0.44–0.47)' },
      { color: '#fdba74', label: 'Moderate baseline (0.47–0.50)' },
      { color: '#f97316', label: 'Elevated baseline (0.50–0.53)' },
      { color: '#9a3412', label: 'Highest baseline (0.53–0.57)' },
    ],
  },
  {
    id: 'rema-2018-exposure',
    name: 'REMA 2018 Exposure Index (Historical)',
    category: 'vulnerability_context',
    categoryLabel: 'Vulnerability Context (REMA 2018)',
    provider: 'REMA (2018) Table 3.12',
    resolution: 'District level (30 ADM2 units)',
    temporalCoverage: '2018 historical baseline',
    units: '0–1 composite index (Rwanda range 0.311–0.452)',
    description: 'District-level climate exposure index from REMA (2018) Table 3.12.',
    limitations: 'Dated 2018 administrative survey context only; does not represent live meteorological rainfall or flood extent.',
    legendItems: [
      { color: '#e0f2fe', label: 'Lower baseline (0.31–0.35)' },
      { color: '#7dd3fc', label: 'Moderate baseline (0.35–0.39)' },
      { color: '#0284c7', label: 'Elevated baseline (0.39–0.42)' },
      { color: '#1e3a8a', label: 'Highest baseline (0.42–0.46)' },
    ],
  },

  // 3. Current Environmental Conditions — Live 30-District National Risk Choropleths
  {
    id: 'national-flood-risk',
    name: 'Live 30-District Flood Risk (National Scan)',
    category: 'current_conditions',
    categoryLabel: 'Current Environmental Conditions',
    provider: 'ISI National Risk Scanner (NASA POWER + Open-Meteo)',
    resolution: 'District level (30 ADM2 units)',
    temporalCoverage: 'Latest persisted 30-district national screening snapshot',
    units: '0–1 provisional flood hazard index',
    description: 'Live district-level flood hazard choropleth computed across all 30 Rwanda ADM2 districts.',
    limitations: 'Requires an Analyst or Admin to run a 30-district scan; provisional screen distinct from Meteo Rwanda official warnings.',
    legendItems: [
      { color: '#64748b', label: 'Unscanned / Unavailable' },
      { color: '#38bdf8', label: 'Low flood risk (< 0.40)' },
      { color: '#f59e0b', label: 'Moderate flood risk (0.40–0.65)' },
      { color: '#dc2626', label: 'High flood risk (≥ 0.65)' },
    ],
  },
  {
    id: 'national-drought-risk',
    name: 'Live 30-District Drought Risk (National Scan)',
    category: 'current_conditions',
    categoryLabel: 'Current Environmental Conditions',
    provider: 'ISI National Risk Scanner (NASA POWER + Open-Meteo)',
    resolution: 'District level (30 ADM2 units)',
    temporalCoverage: 'Latest persisted 30-district national screening snapshot',
    units: '0–1 provisional drought hazard index',
    description: 'Live district-level drought stress choropleth computed across all 30 Rwanda ADM2 districts.',
    limitations: 'Requires an Analyst or Admin to run a 30-district scan; provisional screen based on 30-day rainfall deficit and thermal anomaly.',
    legendItems: [
      { color: '#64748b', label: 'Unscanned / Unavailable' },
      { color: '#22c55e', label: 'Low drought stress (< 0.40)' },
      { color: '#eab308', label: 'Moderate drought stress (0.40–0.65)' },
      { color: '#b91c1c', label: 'High drought stress (≥ 0.65)' },
    ],
  },

  // 3b. Current Environmental Conditions — NASA GIBS
  {
    id: 'nasa-rainfall-anomaly',
    name: 'AIRS Daily Precipitation',
    category: 'current_conditions',
    categoryLabel: 'Current Environmental Conditions',
    provider: 'NASA GIBS (AIRS_Precipitation_Day)',
    resolution: '~25 km (Level 6 WMTS)',
    temporalCoverage: 'Recent daily composite (~3-day latency)',
    units: 'mm/day',
    description: 'Satellite-derived daily precipitation rate from NASA Aqua AIRS.',
    limitations: 'Coarse ~25 km grid and ~3-day latency; displays precipitation rate (mm/day), not drought anomaly percentage.',
    gibsKey: 'nasa-rainfall-anomaly',
    legendItems: [
      { color: '#e0f2fe', label: 'Light precipitation (< 5 mm/day)' },
      { color: '#38bdf8', label: 'Moderate precipitation (5–20 mm/day)' },
      { color: '#2563eb', label: 'Heavy precipitation (20–50 mm/day)' },
      { color: '#1e3a8a', label: 'Intense precipitation (> 50 mm/day)' },
    ],
  },
  {
    id: 'nasa-land-temp',
    name: 'MODIS Daytime Land Surface Temp',
    category: 'current_conditions',
    categoryLabel: 'Current Environmental Conditions',
    provider: 'NASA GIBS (MODIS_Terra_Land_Surface_Temp_Day)',
    resolution: '~1 km (Level 7 WMTS)',
    temporalCoverage: 'Recent daily pass (~3-day latency)',
    units: 'Kelvin (K)',
    description: 'Daytime clear-sky land surface skin temperature from MODIS Terra.',
    limitations: 'Obscured by cloud cover; measures surface skin temperature rather than 2 m air temperature.',
    gibsKey: 'nasa-land-temp',
    legendItems: [
      { color: '#3b82f6', label: 'Cool surface (< 288 K / 15°C)' },
      { color: '#22c55e', label: 'Moderate (288–298 K / 15–25°C)' },
      { color: '#eab308', label: 'Warm (298–308 K / 25–35°C)' },
      { color: '#dc2626', label: 'Hot (> 308 K / > 35°C)' },
    ],
  },
  {
    id: 'nasa-soil-moisture',
    name: 'SMAP Surface Soil Moisture',
    category: 'current_conditions',
    categoryLabel: 'Current Environmental Conditions',
    provider: 'NASA GIBS (SMAP_L3_Passive_Night_Soil_Moisture)',
    resolution: '~9–36 km (Level 6 WMTS)',
    temporalCoverage: 'Recent pass (~5-day latency)',
    units: 'cm³/cm³',
    description: 'Passive microwave top-5 cm surface soil moisture estimate from NASA SMAP.',
    limitations: 'Coarse spatial resolution and ~5-day latency; reduced accuracy over dense mountain forests and steep terrain.',
    gibsKey: 'nasa-soil-moisture',
    legendItems: [
      { color: '#92400e', label: 'Dry surface (< 0.15 cm³/cm³)' },
      { color: '#d97706', label: 'Moderately dry (0.15–0.25)' },
      { color: '#84cc16', label: 'Moderate moisture (0.25–0.35)' },
      { color: '#15803d', label: 'Wet surface (> 0.35 cm³/cm³)' },
    ],
  },
  {
    id: 'nasa-ndvi',
    name: 'MODIS 8-Day NDVI Vegetation',
    category: 'current_conditions',
    categoryLabel: 'Current Environmental Conditions',
    provider: 'NASA GIBS (MODIS_Terra_NDVI_8Day)',
    resolution: '~250 m (Level 9 WMTS)',
    temporalCoverage: 'Recent 8-day composite (~10-day latency)',
    units: 'NDVI (−1 to +1)',
    description: '8-day composite vegetation greenness index from MODIS Terra.',
    limitations: '10-day composite latency; optical sensor affected by persistent highland clouds.',
    gibsKey: 'nasa-ndvi',
    legendItems: [
      { color: '#991b1b', label: 'Bare / sparse (< 0.15)' },
      { color: '#facc15', label: 'Low-moderate cover (0.15–0.40)' },
      { color: '#4ade80', label: 'Healthy vegetation (0.40–0.65)' },
      { color: '#166534', label: 'Dense canopy (> 0.65)' },
    ],
  },
  {
    id: 'nasa-fire',
    name: 'VIIRS Active Thermal Anomalies',
    category: 'current_conditions',
    categoryLabel: 'Current Environmental Conditions',
    provider: 'NASA GIBS (VIIRS_SNPP_Thermal_Anomalies_375m_All)',
    resolution: '375 m vector tiles (Level 8 MVT)',
    temporalCoverage: 'Recent detections (~2-day latency)',
    units: 'Point thermal anomaly detections',
    description: 'Satellite-detected active fire and thermal anomaly hotspots from Suomi NPP VIIRS.',
    limitations: 'Includes agricultural burning and industrial heat sources; ~2-day GIBS archive latency.',
    gibsKey: 'nasa-fire',
    legendItems: [
      { color: '#ff3300', label: 'Active thermal anomaly hotspot (375 m)' },
    ],
  },

  // 3b. Current Environmental Conditions — Sentinel Hub WMTS (rendered only when configured)
  {
    id: 'ndvi',
    name: 'Sentinel-2 NDVI Tiles',
    category: 'current_conditions',
    categoryLabel: 'Current Environmental Conditions',
    provider: 'Sentinel Hub WMTS (Sentinel-2 L2A)',
    resolution: '10 m optical (tile zoom ≤14)',
    temporalCoverage: 'Configured Sentinel Hub WMTS mosaic',
    units: 'NDVI (−1 to +1)',
    description: 'High-resolution Sentinel-2 vegetation greenness mosaic (requires Sentinel Hub WMTS layer configuration).',
    limitations: 'Only renders when NEXT_PUBLIC_SENTINEL_HUB_INSTANCE_ID and NEXT_PUBLIC_SENTINEL_NDVI_LAYER_ID are set.',
    sentinelLayer: 'ndvi',
    legendItems: [
      { color: '#8b0000', label: 'Very sparse (0.0–0.1)' },
      { color: '#ff0000', label: 'Stressed (0.1–0.3)' },
      { color: '#ffff00', label: 'Moderate (0.3–0.5)' },
      { color: '#00cc00', label: 'Healthy (0.5–0.7)' },
      { color: '#006400', label: 'Dense canopy (0.7–1.0)' },
    ],
  },
  {
    id: 'moisture-index',
    name: 'Sentinel-2 Moisture Index (NDMI) Tiles',
    category: 'current_conditions',
    categoryLabel: 'Current Environmental Conditions',
    provider: 'Sentinel Hub WMTS (Sentinel-2 L2A)',
    resolution: '20 m optical (tile zoom ≤14)',
    temporalCoverage: 'Configured Sentinel Hub WMTS mosaic',
    units: 'NDMI (−1 to +1)',
    description: 'High-resolution canopy moisture mosaic using Sentinel-2 B8A/B11 (requires WMTS layer configuration).',
    limitations: 'Only renders when NEXT_PUBLIC_SENTINEL_MOISTURE_LAYER_ID is configured; measures canopy moisture, not deep soil.',
    sentinelLayer: 'moisture',
    legendItems: [
      { color: '#dc2626', label: 'Low moisture / water stress' },
      { color: '#facc15', label: 'Moderate moisture' },
      { color: '#16a34a', label: 'High canopy moisture' },
    ],
  },
  {
    id: 'ndwi',
    name: 'Sentinel-2 Water Index (NDWI) Tiles',
    category: 'current_conditions',
    categoryLabel: 'Current Environmental Conditions',
    provider: 'Sentinel Hub WMTS (Sentinel-2 L2A)',
    resolution: '10 m optical (tile zoom ≤14)',
    temporalCoverage: 'Configured Sentinel Hub WMTS mosaic',
    units: 'NDWI (−1 to +1)',
    description: 'High-resolution open surface water mosaic using Sentinel-2 B03/B08 (requires WMTS layer configuration).',
    limitations: 'Only renders when NEXT_PUBLIC_SENTINEL_NDWI_LAYER_ID is configured; cloud shadows can resemble water.',
    sentinelLayer: 'ndwi',
    legendItems: [
      { color: '#0284c7', label: 'Open surface water (high NDWI)' },
      { color: '#7dd3fc', label: 'Wet / saturated surface' },
      { color: '#65a30d', label: 'Vegetated / dry land' },
    ],
  },
  {
    id: 'false-color',
    name: 'Sentinel-2 False Color (NIR-R-G)',
    category: 'current_conditions',
    categoryLabel: 'Current Environmental Conditions',
    provider: 'Sentinel Hub WMTS (Sentinel-2 L2A)',
    resolution: '10 m optical (tile zoom ≤14)',
    temporalCoverage: 'Configured Sentinel Hub WMTS mosaic',
    units: 'RGB false-color composite (B08/B04/B03)',
    description: 'Near-infrared false-color composite highlighting active vegetation and land surface contrast.',
    limitations: 'Only renders when NEXT_PUBLIC_SENTINEL_FALSE_COLOR_LAYER_ID is configured.',
    sentinelLayer: 'false-color',
    legendItems: [
      { color: '#dc2626', label: 'Healthy vegetation (bright red)' },
      { color: '#64748b', label: 'Urban / bare soil (cyan-gray)' },
      { color: '#0f172a', label: 'Water bodies (dark blue-black)' },
    ],
  },

  // 4. Static Surface Reference
  {
    id: 'nasa-viirs-flood',
    name: 'MODIS Static Surface Water Mask',
    category: 'historical_reference',
    categoryLabel: 'Static Surface Reference',
    provider: 'NASA GIBS (MODIS_Water_Mask)',
    resolution: '~250 m (Level 9 WMTS)',
    temporalCoverage: 'Static permanent water reference',
    units: 'Binary water / land mask',
    description: 'Static reference map of permanent lakes and major rivers (such as Lake Kivu and Lake Muhazi).',
    limitations: 'Static reference layer only — does not detect temporary flood inundation or storm runoff.',
    gibsKey: 'nasa-viirs-flood',
    legendItems: [
      { color: '#0369a1', label: 'Permanent surface water' },
      { color: '#e2e8f0', label: 'Land surface' },
    ],
  },
] as const;

export const DEFAULT_ACTIVE_MAP_LAYERS: readonly string[] = [
  'rwanda-adm2-boundaries',
];

export function getMapLayerById(id: string): MapLayerDefinition | undefined {
  return MAP_LAYERS.find((layer) => layer.id === id);
}

export function getMapLayersByCategory(category: MapLayerCategory): MapLayerDefinition[] {
  return MAP_LAYERS.filter((layer) => layer.category === category);
}
