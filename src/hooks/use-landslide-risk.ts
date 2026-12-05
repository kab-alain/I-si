/**
 * React Hook: Landslide Risk Assessment
 *
 * Legacy hook retained for potential Phase 4 integration; rejects missing rainfall
 * or soil-moisture inputs rather than substituting defaults.
 */

import { useQuery } from '@tanstack/react-query';
import { calculateLandslideRiskForLocation } from '@/lib/data/landslide-risk-index';
import { landslidesCache, generateCacheKey } from '@/lib/db/cache-service';

interface UseLandslideRiskOptions {
  lat: number;
  lon: number;
  slope: number; // degrees
  enabled?: boolean;
}

export function useLandslideRisk({
  lat,
  lon,
  slope,
  enabled = true,
}: UseLandslideRiskOptions) {
  return useQuery({
    queryKey: ['landslide-risk', lat, lon, slope],
    queryFn: async () => {
      const cacheKey = generateCacheKey('landslide-risk', { lat, lon, slope });
      const cached = await landslidesCache.get(cacheKey);

      if (cached) {
        return cached;
      }

      const { fetchHistoricalWeather } = await import('@/lib/api/open-meteo');

      const endDate = new Date();
      const startDate = new Date();
      startDate.setDate(endDate.getDate() - 7);

      const weatherData = await fetchHistoricalWeather({
        latitude: lat,
        longitude: lon,
        start_date: startDate.toISOString().split('T')[0],
        end_date: endDate.toISOString().split('T')[0],
        daily: ['precipitation_sum'],
        hourly: ['soil_moisture_0_to_10cm'],
      });

      const precipData = (weatherData.daily?.precipitation_sum || []).filter(
        (v): v is number => typeof v === 'number' && Number.isFinite(v)
      );

      if (precipData.length === 0) {
        throw new Error('Landslide rainfall inputs unavailable');
      }

      const rainfall24h = precipData.slice(-1)[0];
      const rainfall72h = precipData.slice(-3).reduce((sum, val) => sum + val, 0);
      const rainfall7d = precipData.reduce((sum, val) => sum + val, 0);

      const soilMoistureData = (weatherData.hourly?.soil_moisture_0_to_10cm || []).filter(
        (v): v is number => typeof v === 'number' && Number.isFinite(v)
      );
      if (soilMoistureData.length === 0) {
        throw new Error('Landslide soil moisture inputs unavailable');
      }
      const recentMoisture = soilMoistureData.slice(-24);
      const soilMoisture =
        recentMoisture.reduce((sum, val) => sum + val, 0) / recentMoisture.length;

      const riskResult = await calculateLandslideRiskForLocation(
        lat,
        lon,
        slope,
        rainfall24h,
        rainfall72h,
        rainfall7d,
        soilMoisture
      );

      await landslidesCache.set(cacheKey, riskResult);
      return riskResult;
    },
    enabled,
    staleTime: 1000 * 60 * 30,
    gcTime: 1000 * 60 * 60 * 24,
  });
}

export function useLandslideHistory(lat: number, lon: number, radiusKm: number = 50) {
  return useQuery({
    queryKey: ['landslide-history', lat, lon, radiusKm],
    queryFn: async () => {
      const { getLandslideHistorySummary } = await import('@/lib/api/nasa-landslide');
      return getLandslideHistorySummary(lat, lon, radiusKm);
    },
    staleTime: 1000 * 60 * 60 * 24,
    gcTime: 1000 * 60 * 60 * 24 * 7,
  });
}
