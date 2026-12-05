import { useQuery } from '@tanstack/react-query';
import { nasaPowerAPI } from '@/lib/api/nasa-power';
import { format, subYears } from 'date-fns';

/**
 * Extended historical data hook for deep analysis (1–10 years)
 * Uses NASA POWER API (0.5° × 0.625° MERRA-2/GEOS-IT daily grid, back to 1981).
 */

export interface DeepHistoricalDataPoint {
  date: string;
  temperature?: number;
  precipitation?: number;
  humidity?: number;
  windSpeed?: number;
}

export interface MonthlyAggregatedData {
  month: string;
  year: number;
  avgTemp: number;
  totalPrecip: number;
  avgHumidity: number;
  maxTemp: number;
  minTemp: number;
  rainyDays: number;
}

export interface FloodRiskHistoricalData {
  year: number;
  month: number;
  extremeRainfallEvents: number; // Days with >50mm
  totalPrecipitation: number;
  maxDailyPrecipitation: number;
  consecutiveRainyDays: number;
  floodRiskScore: number; // 0-100 indicative historical screen
}

export interface DroughtRiskHistoricalData {
  year: number;
  month: number;
  dryDays: number; // Valid days with <1mm rain
  totalPrecipitation: number;
  precipitationDeficit: number; // Compared to period mean
  consecutiveDryDays: number;
  droughtRiskScore: number; // 0-100 indicative historical screen
}

const DEFAULT_KIGALI = { lat: -1.9536, lon: 30.0606 };
const MIN_DAYS_PER_MONTH = 25;

export function useDeepHistoricalData(
  years: number = 3,
  lat: number = DEFAULT_KIGALI.lat,
  lon: number = DEFAULT_KIGALI.lon
) {
  return useQuery({
    queryKey: ['deep-historical-data', years, lat, lon],
    queryFn: async () => {
      try {
        const endDate = new Date();
        const startDate = subYears(endDate, years);

        const [tempData, precipData, humidityData, windData] = await Promise.all([
          nasaPowerAPI.getTemperatureData(lat, lon, format(startDate, 'yyyyMMdd'), format(endDate, 'yyyyMMdd')),
          nasaPowerAPI.getRainfallData(lat, lon, format(startDate, 'yyyyMMdd'), format(endDate, 'yyyyMMdd')),
          nasaPowerAPI.getHumidityData(lat, lon, format(startDate, 'yyyyMMdd'), format(endDate, 'yyyyMMdd')),
          nasaPowerAPI.getWindData(lat, lon, format(startDate, 'yyyyMMdd'), format(endDate, 'yyyyMMdd')),
        ]);

        const temps = tempData?.properties?.parameter?.T2M || {};
        const precips = precipData?.properties?.parameter?.PRECTOTCORR || {};
        const humidity = humidityData?.properties?.parameter?.RH2M || {};
        const wind = windData?.properties?.parameter?.WS10M || {};

        const dataPoints: DeepHistoricalDataPoint[] = Object.keys(temps)
          .map(dateStr => ({
            date: formatDate(dateStr),
            temperature: isValidValue(temps[dateStr], -90) ? temps[dateStr] : undefined,
            precipitation: isValidValue(precips[dateStr], 0) ? precips[dateStr] : undefined,
            humidity: isValidValue(humidity[dateStr], 0) ? humidity[dateStr] : undefined,
            windSpeed: isValidValue(wind[dateStr], 0) ? wind[dateStr] : undefined,
          }))
          .filter(d => d.temperature !== undefined || d.precipitation !== undefined);

        return dataPoints;
      } catch (error) {
        console.error('Deep historical data error:', error);
        return [];
      }
    },
    staleTime: 1000 * 60 * 60,
    enabled: years > 0 && years <= 10,
  });
}

export function useMonthlyAggregatedData(
  years: number = 3,
  lat: number = DEFAULT_KIGALI.lat,
  lon: number = DEFAULT_KIGALI.lon
) {
  const { data: dailyData, isLoading } = useDeepHistoricalData(years, lat, lon);

  return useQuery({
    queryKey: ['monthly-aggregated', years, lat, lon],
    queryFn: async () => {
      if (!dailyData || dailyData.length === 0) return [];

      const monthlyMap = new Map<string, DeepHistoricalDataPoint[]>();
      dailyData.forEach(point => {
        const monthKey = point.date.slice(0, 7);
        if (!monthlyMap.has(monthKey)) monthlyMap.set(monthKey, []);
        monthlyMap.get(monthKey)!.push(point);
      });

      const monthlyData: MonthlyAggregatedData[] = [];
      monthlyMap.forEach((points, monthKey) => {
        const [year] = monthKey.split('-').map(Number);
        const temps = points.map(p => p.temperature).filter((t): t is number => t !== undefined);
        const precips = points.map(p => p.precipitation).filter((p): p is number => p !== undefined);
        const humidities = points.map(p => p.humidity).filter((h): h is number => h !== undefined);

        if (temps.length < MIN_DAYS_PER_MONTH || precips.length < MIN_DAYS_PER_MONTH) return;

        monthlyData.push({
          month: monthKey,
          year,
          avgTemp: temps.reduce((a, b) => a + b, 0) / temps.length,
          totalPrecip: precips.reduce((a, b) => a + b, 0),
          avgHumidity: humidities.length > 0 ? humidities.reduce((a, b) => a + b, 0) / humidities.length : 0,
          maxTemp: Math.max(...temps),
          minTemp: Math.min(...temps),
          rainyDays: precips.filter(p => p > 1).length,
        });
      });

      return monthlyData.sort((a, b) => a.month.localeCompare(b.month));
    },
    enabled: !isLoading && !!dailyData && dailyData.length > 0,
    staleTime: 1000 * 60 * 60,
  });
}

export function useHistoricalFloodRisk(
  years: number = 5,
  lat: number = DEFAULT_KIGALI.lat,
  lon: number = DEFAULT_KIGALI.lon
) {
  const { data: dailyData, isLoading } = useDeepHistoricalData(years, lat, lon);

  return useQuery({
    queryKey: ['historical-flood-risk', years, lat, lon],
    queryFn: async () => {
      if (!dailyData || dailyData.length === 0) return [];

      const monthlyMap = new Map<string, DeepHistoricalDataPoint[]>();
      dailyData.forEach(point => {
        const monthKey = point.date.slice(0, 7);
        if (!monthlyMap.has(monthKey)) monthlyMap.set(monthKey, []);
        monthlyMap.get(monthKey)!.push(point);
      });

      const floodRiskData: FloodRiskHistoricalData[] = [];
      monthlyMap.forEach((points, monthKey) => {
        const [year, month] = monthKey.split('-').map(Number);
        const precips = points.map(p => p.precipitation).filter((p): p is number => p !== undefined);
        if (precips.length < MIN_DAYS_PER_MONTH) return;

        const extremeEvents = precips.filter(p => p > 50).length;

        let maxConsecutive = 0;
        let currentConsecutive = 0;
        points.forEach(point => {
          if (point.precipitation !== undefined && point.precipitation > 5) {
            currentConsecutive++;
            maxConsecutive = Math.max(maxConsecutive, currentConsecutive);
          } else {
            currentConsecutive = 0;
          }
        });

        const totalPrecip = precips.reduce((a, b) => a + b, 0);
        const maxDaily = Math.max(...precips);

        let riskScore = 0;
        riskScore += extremeEvents * 20;
        riskScore += maxConsecutive > 5 ? 25 : 0;
        riskScore += maxDaily > 80 ? 30 : maxDaily > 60 ? 20 : maxDaily > 40 ? 10 : 0;
        riskScore += totalPrecip > 300 ? 25 : totalPrecip > 200 ? 15 : 0;
        riskScore = Math.min(100, riskScore);

        floodRiskData.push({
          year,
          month,
          extremeRainfallEvents: extremeEvents,
          totalPrecipitation: totalPrecip,
          maxDailyPrecipitation: maxDaily,
          consecutiveRainyDays: maxConsecutive,
          floodRiskScore: riskScore,
        });
      });

      return floodRiskData.sort((a, b) => (a.year !== b.year ? a.year - b.year : a.month - b.month));
    },
    enabled: !isLoading && !!dailyData && dailyData.length > 0,
    staleTime: 1000 * 60 * 60,
  });
}

export function useHistoricalDroughtRisk(
  years: number = 5,
  lat: number = DEFAULT_KIGALI.lat,
  lon: number = DEFAULT_KIGALI.lon
) {
  const { data: dailyData, isLoading } = useDeepHistoricalData(years, lat, lon);

  return useQuery({
    queryKey: ['historical-drought-risk', years, lat, lon],
    queryFn: async () => {
      if (!dailyData || dailyData.length === 0) return [];

      const allPrecips = dailyData
        .map(p => p.precipitation)
        .filter((p): p is number => p !== undefined);
      if (allPrecips.length < MIN_DAYS_PER_MONTH) return [];

      const longTermAvgDaily = allPrecips.reduce((a, b) => a + b, 0) / allPrecips.length;
      if (longTermAvgDaily <= 0) return [];

      const monthlyMap = new Map<string, DeepHistoricalDataPoint[]>();
      dailyData.forEach(point => {
        const monthKey = point.date.slice(0, 7);
        if (!monthlyMap.has(monthKey)) monthlyMap.set(monthKey, []);
        monthlyMap.get(monthKey)!.push(point);
      });

      const droughtRiskData: DroughtRiskHistoricalData[] = [];
      monthlyMap.forEach((points, monthKey) => {
        const [year, month] = monthKey.split('-').map(Number);
        const precips = points.map(p => p.precipitation).filter((p): p is number => p !== undefined);
        // Never score incomplete months or treat missing values as dry days
        if (precips.length < MIN_DAYS_PER_MONTH) return;

        const dryDays = precips.filter(p => p < 1).length;

        let maxConsecutiveDry = 0;
        let currentConsecutiveDry = 0;
        points.forEach(point => {
          if (point.precipitation !== undefined && point.precipitation < 1) {
            currentConsecutiveDry++;
            maxConsecutiveDry = Math.max(maxConsecutiveDry, currentConsecutiveDry);
          } else {
            currentConsecutiveDry = 0;
          }
        });

        const totalPrecip = precips.reduce((a, b) => a + b, 0);
        const expectedPrecip = longTermAvgDaily * precips.length;
        const deficit = expectedPrecip - totalPrecip;
        const deficitPercent = (deficit / expectedPrecip) * 100;

        let riskScore = 0;
        riskScore += deficitPercent > 50 ? 35 : deficitPercent > 30 ? 25 : deficitPercent > 15 ? 15 : 0;
        riskScore += maxConsecutiveDry > 20 ? 30 : maxConsecutiveDry > 14 ? 20 : maxConsecutiveDry > 7 ? 10 : 0;
        riskScore += dryDays > 20 ? 25 : dryDays > 15 ? 15 : 0;
        riskScore += totalPrecip < 30 ? 10 : 0;
        riskScore = Math.min(100, riskScore);

        droughtRiskData.push({
          year,
          month,
          dryDays,
          totalPrecipitation: totalPrecip,
          precipitationDeficit: deficit,
          consecutiveDryDays: maxConsecutiveDry,
          droughtRiskScore: riskScore,
        });
      });

      return droughtRiskData.sort((a, b) => (a.year !== b.year ? a.year - b.year : a.month - b.month));
    },
    enabled: !isLoading && !!dailyData && dailyData.length > 0,
    staleTime: 1000 * 60 * 60,
  });
}

function isValidValue(value: unknown, min = -90): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value !== -999;
}

function formatDate(dateStr: string): string {
  if (dateStr.length === 8) {
    return `${dateStr.substring(0, 4)}-${dateStr.substring(4, 6)}-${dateStr.substring(6, 8)}`;
  }
  return dateStr;
}
