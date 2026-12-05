/**
 * Satellite Data API Integration
 * Provides access to various satellite-derived climate and environmental data
 */

export interface NDVIData {
  date: string;
  value: number;
  quality: 'high' | 'medium' | 'low';
  source: 'MODIS' | 'Landsat' | 'Sentinel-2';
}

export interface LandSurfaceTemperature {
  date: string;
  dayTemp: number;
  nightTemp: number;
  average: number;
  source: 'MODIS' | 'Landsat';
}

export interface SoilMoisture {
  date: string;
  surface: number; // 0-1 scale
  rootZone: number; // 0-1 scale
  source: 'SMAP' | 'SMOS' | 'Sentinel-1';
}

export interface Evapotranspiration {
  date: string;
  actual: number; // mm/day
  potential: number; // mm/day
  ratio: number; // actual/potential
  source: 'MODIS' | 'Landsat';
}

export interface LandUseData {
  type: 'agricultural' | 'forest' | 'urban' | 'water' | 'barren';
  percentage: number;
  area: number; // km²
  change: number; // % change from previous year
}

export interface SatelliteDataResponse {
  coordinates: {
    lat: number;
    lon: number;
  };
  timeRange: {
    start: string;
    end: string;
  };
  ndvi: NDVIData[];
  landSurfaceTemp: LandSurfaceTemperature[];
  soilMoisture: SoilMoisture[];
  evapotranspiration: Evapotranspiration[];
  landUse: LandUseData[];
  metadata: {
    resolution: string;
    cloudCover: number;
    processingDate: string;
  };
}

/**
 * Calculate NDVI from satellite imagery
 * NDVI = (NIR - Red) / (NIR + Red)
 */
export function calculateNDVI(nir: number, red: number): number {
  if (nir + red === 0) return 0;
  return (nir - red) / (nir + red);
}

/**
 * Calculate vegetation health index from NDVI
 */
export function calculateVegetationHealth(ndvi: number): {
  health: 'excellent' | 'good' | 'moderate' | 'poor' | 'critical';
  score: number;
} {
  if (ndvi >= 0.7) return { health: 'excellent', score: 1.0 };
  if (ndvi >= 0.5) return { health: 'good', score: 0.8 };
  if (ndvi >= 0.3) return { health: 'moderate', score: 0.6 };
  if (ndvi >= 0.1) return { health: 'poor', score: 0.4 };
  return { health: 'critical', score: 0.2 };
}

/**
 * Calculate drought stress from soil moisture and evapotranspiration
 */
export function calculateDroughtStress(
  soilMoisture: number,
  evapotranspiration: number,
  potentialET: number
): {
  stress: 'none' | 'mild' | 'moderate' | 'severe' | 'extreme';
  score: number;
} {
  const etRatio = evapotranspiration / potentialET;
  const combinedScore = (1 - soilMoisture) * 0.6 + (1 - etRatio) * 0.4;
  
  if (combinedScore >= 0.8) return { stress: 'extreme', score: combinedScore };
  if (combinedScore >= 0.6) return { stress: 'severe', score: combinedScore };
  if (combinedScore >= 0.4) return { stress: 'moderate', score: combinedScore };
  if (combinedScore >= 0.2) return { stress: 'mild', score: combinedScore };
  return { stress: 'none', score: combinedScore };
}

/**
 * Fetch satellite data from Sentinel Hub API
 */
export async function fetchSatelliteData(
  lat: number,
  lon: number,
  startDate: string,
  endDate: string,
  dataTypes: ('ndvi' | 'lst' | 'soil' | 'et' | 'landuse')[] = ['ndvi', 'lst']
): Promise<SatelliteDataResponse> {
  void [lat,lon,startDate,endDate,dataTypes];
  throw new Error('Historical numerical satellite series unavailable. See the current assessment for the latest quality-screened observation.');
}
