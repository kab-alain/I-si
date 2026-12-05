import { useQuery } from '@tanstack/react-query';
import { nasaPowerAPI } from '@/lib/api/nasa-power';
import { terrainContext } from '@/lib/data/terrain-context';
import { FIVE_PROVINCE_BENCHMARK_DISTRICTS } from '@/lib/data/rwanda-districts';
import { subDays, format } from 'date-fns';

// Kigali (Nyarugenge District) default point
const DEFAULT_KIGALI = { lat: -1.9712, lon: 30.0322 };

// Validate NASA POWER numeric readings against fill values (e.g. -999)
function isValidValue(value: unknown, min = -90): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value !== -999;
}

export interface HistoricalDataPoint {
  date: string;
  temperature?: number;
  tempMax?: number;
  tempMin?: number;
  precipitation?: number;
  humidity?: number;
  windSpeed?: number;
  solarRadiation?: number;
}

export function useHistoricalTemperature(
  days: number = 30,
  lat: number = DEFAULT_KIGALI.lat,
  lon: number = DEFAULT_KIGALI.lon
) {
  return useQuery({
    queryKey: ['historical-temperature', days, lat.toFixed(4), lon.toFixed(4)],
    queryFn: async () => {
      const endDate = new Date();
      const startDate = subDays(endDate, days);

      const data = await nasaPowerAPI.getTemperatureData(
        lat,
        lon,
        format(startDate, 'yyyyMMdd'),
        format(endDate, 'yyyyMMdd')
      );

      if (!data?.properties?.parameter) return [];

      const temps = data.properties.parameter.T2M || {};
      const tempMaxs = data.properties.parameter.T2M_MAX || {};
      const tempMins = data.properties.parameter.T2M_MIN || {};

      const result: HistoricalDataPoint[] = Object.keys(temps)
        .map((dateStr) => ({
          date: formatDate(dateStr),
          temperature: isValidValue(temps[dateStr], -90) ? temps[dateStr] : undefined,
          tempMax: isValidValue(tempMaxs[dateStr], -90) ? tempMaxs[dateStr] : undefined,
          tempMin: isValidValue(tempMins[dateStr], -90) ? tempMins[dateStr] : undefined,
        }))
        .filter((d) => d.temperature !== undefined);

      return result;
    },
    staleTime: 1000 * 60 * 30,
  });
}

export function useHistoricalPrecipitation(
  days: number = 30,
  lat: number = DEFAULT_KIGALI.lat,
  lon: number = DEFAULT_KIGALI.lon
) {
  return useQuery({
    queryKey: ['historical-precipitation', days, lat.toFixed(4), lon.toFixed(4)],
    queryFn: async () => {
      const endDate = new Date();
      const startDate = subDays(endDate, days);

      const data = await nasaPowerAPI.getRainfallData(
        lat,
        lon,
        format(startDate, 'yyyyMMdd'),
        format(endDate, 'yyyyMMdd')
      );

      if (!data?.properties?.parameter?.PRECTOTCORR) return [];

      const precip = data.properties.parameter.PRECTOTCORR;

      const result: HistoricalDataPoint[] = Object.keys(precip)
        .map((dateStr) => ({
          date: formatDate(dateStr),
          precipitation: isValidValue(precip[dateStr], 0) ? precip[dateStr] : undefined,
        }))
        .filter((d) => d.precipitation !== undefined);

      return result;
    },
    staleTime: 1000 * 60 * 30,
  });
}

export function useClimateStatistics(
  days: number = 30,
  lat: number = DEFAULT_KIGALI.lat,
  lon: number = DEFAULT_KIGALI.lon
) {
  const tempData = useHistoricalTemperature(days, lat, lon);
  const precipData = useHistoricalPrecipitation(days, lat, lon);

  const hasTemp = Boolean(tempData.data && tempData.data.length > 0);
  const hasPrecip = Boolean(precipData.data && precipData.data.length > 0);

  if (!hasTemp || !hasPrecip) {
    return {
      data: null,
      isLoading: tempData.isLoading || precipData.isLoading,
      error: tempData.error || precipData.error,
    };
  }

  const temps = tempData.data!.map((d) => d.temperature!).filter((v) => Number.isFinite(v));
  const precips = precipData.data!.map((d) => d.precipitation!).filter((v) => Number.isFinite(v));

  let trend: 'increasing' | 'decreasing' | 'stable' = 'stable';
  if (temps.length >= 2) {
    const mid = Math.floor(temps.length / 2);
    const firstAvg = temps.slice(0, mid).reduce((a, b) => a + b, 0) / mid;
    const secondHalf = temps.slice(mid);
    const secondAvg = secondHalf.reduce((a, b) => a + b, 0) / secondHalf.length;
    if (secondAvg > firstAvg + 0.5) trend = 'increasing';
    else if (secondAvg < firstAvg - 0.5) trend = 'decreasing';
  }

  const precipTotal = precips.reduce((a, b) => a + b, 0);

  const stats = {
    temperature: {
      average: temps.reduce((a, b) => a + b, 0) / temps.length,
      max: Math.max(...temps),
      min: Math.min(...temps),
      trend,
    },
    precipitation: {
      total: precipTotal,
      average: precipTotal / precips.length,
      max: Math.max(...precips),
      rainyDays: precips.filter((p) => p > 1).length,
    },
  };

  return {
    data: stats,
    isLoading: tempData.isLoading || precipData.isLoading,
    error: tempData.error || precipData.error,
  };
}

export function useMultiLocationComparison() {
  return useQuery({
    queryKey: ['multi-location-comparison-5-provinces-v1'],
    queryFn: async () => {
      const endDate = new Date();
      // Query 14 days so ~2-5 day NASA POWER lag still leaves valid daily readings
      const startDate = subDays(endDate, 14);

      const results = await Promise.all(
        FIVE_PROVINCE_BENCHMARK_DISTRICTS.map(async (district) => {
          const [tempData, terrain] = await Promise.all([
            nasaPowerAPI.getTemperatureData(
              district.lat,
              district.lon,
              format(startDate, 'yyyyMMdd'),
              format(endDate, 'yyyyMMdd')
            ),
            terrainContext(district.lat, district.lon),
          ]);

          const temps = tempData?.properties?.parameter?.T2M
            ? Object.values(tempData.properties.parameter.T2M).filter((v): v is number =>
                isValidValue(v, -90)
              )
            : [];

          if (temps.length === 0 || !terrain) return null;

          const recentTemps = temps.slice(-7);
          const avgTemp = recentTemps.reduce((a, b) => a + b, 0) / recentTemps.length;

          return {
            location: `${district.name} (${district.province.replace(' Province', '')})`,
            province: district.province,
            avgTemperature: avgTemp,
            elevation: terrain.elevation,
            lat: district.lat,
            lon: district.lon,
            rema2018Exposure: district.rema2018.exposure,
            rema2018Vulnerability: district.rema2018.vulnerability,
          };
        })
      );

      return results.filter((item): item is NonNullable<typeof item> => item !== null);
    },
    staleTime: 1000 * 60 * 60,
  });
}

export function useHumidityData(
  days: number = 30,
  lat: number = DEFAULT_KIGALI.lat,
  lon: number = DEFAULT_KIGALI.lon
) {
  return useQuery({
    queryKey: ['humidity-data', days, lat.toFixed(4), lon.toFixed(4)],
    queryFn: async () => {
      const endDate = new Date();
      const startDate = subDays(endDate, days);
      const data = await nasaPowerAPI.getHumidityData(
        lat,
        lon,
        format(startDate, 'yyyyMMdd'),
        format(endDate, 'yyyyMMdd')
      );
      if (!data?.properties?.parameter?.RH2M) return [];
      const humidity = data.properties.parameter.RH2M;
      return Object.entries(humidity)
        .filter(([, value]) => isValidValue(value, 0))
        .map(([dateStr, value]) => ({ date: formatDate(dateStr), humidity: value as number }));
    },
    staleTime: 1000 * 60 * 30,
  });
}

export function useWindData(
  days: number = 30,
  lat: number = DEFAULT_KIGALI.lat,
  lon: number = DEFAULT_KIGALI.lon
) {
  return useQuery({
    queryKey: ['wind-data', days, lat.toFixed(4), lon.toFixed(4)],
    queryFn: async () => {
      const endDate = new Date();
      const startDate = subDays(endDate, days);
      const data = await nasaPowerAPI.getWindData(
        lat,
        lon,
        format(startDate, 'yyyyMMdd'),
        format(endDate, 'yyyyMMdd')
      );
      if (!data?.properties?.parameter?.WS10M) return [];
      const wind = data.properties.parameter.WS10M;
      return Object.entries(wind)
        .filter(([, value]) => isValidValue(value, 0))
        .map(([dateStr, value]) => ({ date: formatDate(dateStr), windSpeed: value as number }));
    },
    staleTime: 1000 * 60 * 30,
  });
}

export function useSolarRadiationData(
  days: number = 30,
  lat: number = DEFAULT_KIGALI.lat,
  lon: number = DEFAULT_KIGALI.lon
) {
  return useQuery({
    queryKey: ['solar-radiation-data', days, lat.toFixed(4), lon.toFixed(4)],
    queryFn: async () => {
      const endDate = new Date();
      const startDate = subDays(endDate, days);
      const data = await nasaPowerAPI.getSolarData(
        lat,
        lon,
        format(startDate, 'yyyyMMdd'),
        format(endDate, 'yyyyMMdd')
      );
      if (!data?.properties?.parameter?.ALLSKY_SFC_SW_DWN) return [];
      const solar = data.properties.parameter.ALLSKY_SFC_SW_DWN;
      return Object.entries(solar)
        .filter(([, value]) => isValidValue(value, 0))
        .map(([dateStr, value]) => ({
          date: formatDate(dateStr),
          solarRadiation: value as number,
        }));
    },
    staleTime: 1000 * 60 * 30,
  });
}

function formatDate(dateStr: string): string {
  if (dateStr.length === 8) {
    return `${dateStr.substring(0, 4)}-${dateStr.substring(4, 6)}-${dateStr.substring(6, 8)}`;
  }
  return dateStr;
}
