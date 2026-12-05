/**
 * React Hook: Extreme Weather Threshold Exceedances
 *
 * Fetches Open-Meteo Historical Archive threshold exceedances with client cache
 * (only caches successful provider responses, never unavailable error states).
 */

import { useQuery } from '@tanstack/react-query';
import { fetchExtremeWeatherEvents, type ExtremeWeatherResponse } from '@/lib/api/extreme-weather';
import { extremeEventsCache, generateCacheKey } from '@/lib/db/cache-service';

interface UseExtremeWeatherEventsOptions {
  lat: number;
  lon: number;
  startDate: string;
  endDate: string;
  enabled?: boolean;
}

export function useExtremeWeatherEvents({
  lat,
  lon,
  startDate,
  endDate,
  enabled = true,
}: UseExtremeWeatherEventsOptions) {
  return useQuery<ExtremeWeatherResponse>({
    queryKey: ['extreme-weather-events-v2', lat, lon, startDate, endDate],
    queryFn: async () => {
      const cacheKey = generateCacheKey('extreme-events-v2', { lat, lon, startDate, endDate });
      const cached = await extremeEventsCache.get<ExtremeWeatherResponse>(cacheKey);

      if (cached && cached.metadata?.status === 'available') {
        return cached;
      }

      const data = await fetchExtremeWeatherEvents(lat, lon, startDate, endDate);

      if (data.metadata.status === 'available') {
        await extremeEventsCache.set<ExtremeWeatherResponse>(cacheKey, data);
      }

      return data;
    },
    enabled,
    staleTime: 1000 * 60 * 60 * 24,
    gcTime: 1000 * 60 * 60 * 24 * 7,
  });
}

export function useExtremeWeatherEventsForTimeRange(
  lat: number,
  lon: number,
  timeRange: '30d' | '90d' | '1y' | '2y'
) {
  const endDate = new Date();
  const startDate = new Date();

  switch (timeRange) {
    case '30d':
      startDate.setDate(endDate.getDate() - 30);
      break;
    case '90d':
      startDate.setDate(endDate.getDate() - 90);
      break;
    case '1y':
      startDate.setFullYear(endDate.getFullYear() - 1);
      break;
    case '2y':
      startDate.setFullYear(endDate.getFullYear() - 2);
      break;
  }

  return useExtremeWeatherEvents({
    lat,
    lon,
    startDate: startDate.toISOString().split('T')[0],
    endDate: endDate.toISOString().split('T')[0],
  });
}
