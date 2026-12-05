/**
 * Open-Meteo API Client
 *
 * Public weather archive and forecast API (Open-Meteo, CC BY 4.0 for non-commercial use).
 * Archive API uses ERA5 / IFS reanalysis (~11–25 km grid); Forecast API provides up to 16-day NWP forecasts.
 *
 * Documentation: https://open-meteo.com/en/docs
 * Archive API: https://open-meteo.com/en/docs/historical-weather-api
 */

import axios from 'axios';

const HISTORICAL_API_BASE = 'https://archive-api.open-meteo.com/v1/archive';
const FORECAST_API_BASE = 'https://api.open-meteo.com/v1/forecast';

export interface OpenMeteoHistoricalParams {
  latitude: number;
  longitude: number;
  start_date: string; // YYYY-MM-DD
  end_date: string; // YYYY-MM-DD
  hourly?: string[];
  daily?: string[];
  timezone?: string;
}

export interface OpenMeteoForecastParams {
  latitude: number;
  longitude: number;
  hourly?: string[];
  daily?: string[];
  timezone?: string;
}

export interface OpenMeteoHourlyData {
  time: string[];
  temperature_2m?: (number | null)[];
  relative_humidity_2m?: (number | null)[];
  precipitation?: (number | null)[];
  rain?: (number | null)[];
  snowfall?: (number | null)[];
  soil_moisture_0_to_10cm?: (number | null)[];
  soil_moisture_10_to_40cm?: (number | null)[];
  soil_temperature_0_to_10cm?: (number | null)[];
  wind_speed_10m?: (number | null)[];
  wind_direction_10m?: (number | null)[];
  surface_pressure?: (number | null)[];
  cloud_cover?: (number | null)[];
}

export interface OpenMeteoDailyData {
  time: string[];
  temperature_2m_max?: (number | null)[];
  temperature_2m_min?: (number | null)[];
  temperature_2m_mean?: (number | null)[];
  precipitation_sum?: (number | null)[];
  rain_sum?: (number | null)[];
  precipitation_hours?: (number | null)[];
  wind_speed_10m_max?: (number | null)[];
  et0_fao_evapotranspiration?: (number | null)[];
}

export interface OpenMeteoHistoricalResponse {
  latitude: number;
  longitude: number;
  elevation: number;
  timezone: string;
  timezone_abbreviation: string;
  hourly?: OpenMeteoHourlyData;
  daily?: OpenMeteoDailyData;
  hourly_units?: Record<string, string>;
  daily_units?: Record<string, string>;
}

export interface OpenMeteoForecastResponse extends OpenMeteoHistoricalResponse {
  current_weather?: {
    temperature: number;
    windspeed: number;
    winddirection: number;
    weathercode: number;
    time: string;
  };
}

/**
 * Fetch historical weather data
 */
export async function fetchHistoricalWeather(
  params: OpenMeteoHistoricalParams
): Promise<OpenMeteoHistoricalResponse> {
  try {
    const queryParams = new URLSearchParams({
      latitude: params.latitude.toString(),
      longitude: params.longitude.toString(),
      start_date: params.start_date,
      end_date: params.end_date,
      timezone: params.timezone || 'Africa/Kigali',
    });

    if (params.hourly && params.hourly.length > 0) {
      queryParams.append('hourly', params.hourly.join(','));
    }

    if (params.daily && params.daily.length > 0) {
      queryParams.append('daily', params.daily.join(','));
    }

    const url = `${HISTORICAL_API_BASE}?${queryParams.toString()}`;
    const response = await axios.get<OpenMeteoHistoricalResponse>(url, {
      timeout: 30000,
    });

    return response.data;
  } catch (error) {
    console.error('[Open-Meteo] Error fetching historical data:', error);
    throw new Error('Failed to fetch historical weather data from Open-Meteo');
  }
}

/**
 * Fetch weather forecast (next 16 days)
 */
export async function fetchWeatherForecast(
  params: OpenMeteoForecastParams
): Promise<OpenMeteoForecastResponse> {
  try {
    const queryParams = new URLSearchParams({
      latitude: params.latitude.toString(),
      longitude: params.longitude.toString(),
      timezone: params.timezone || 'Africa/Kigali',
      current_weather: 'true',
    });

    if (params.hourly && params.hourly.length > 0) {
      queryParams.append('hourly', params.hourly.join(','));
    }

    if (params.daily && params.daily.length > 0) {
      queryParams.append('daily', params.daily.join(','));
    }

    const url = `${FORECAST_API_BASE}?${queryParams.toString()}`;
    const response = await axios.get<OpenMeteoForecastResponse>(url, {
      timeout: 30000,
    });

    return response.data;
  } catch (error) {
    console.error('[Open-Meteo] Error fetching forecast:', error);
    throw new Error('Failed to fetch weather forecast from Open-Meteo');
  }
}

/**
 * Detect meteorological threshold exceedances from Open-Meteo Historical Archive data.
 * Only reports actual threshold exceedances on finite values; does not synthesize
 * return periods, flood water levels, affected areas, or impact percentages.
 */
export async function detectExtremeWeatherEvents(
  lat: number,
  lon: number,
  startDate: string,
  endDate: string
) {
  const data = await fetchHistoricalWeather({
    latitude: lat,
    longitude: lon,
    start_date: startDate,
    end_date: endDate,
    daily: [
      'temperature_2m_max',
      'temperature_2m_min',
      'temperature_2m_mean',
      'precipitation_sum',
      'precipitation_hours',
      'wind_speed_10m_max',
      'et0_fao_evapotranspiration',
    ],
  });

  return {
    heatWaves: detectHeatWavesFromData(data),
    coldSpells: detectColdSpellsFromData(data),
    droughts: detectDroughtsFromData(data),
    floods: detectFloodsFromData(data),
    heavyRain: detectHeavyRainFromData(data),
  };
}

/**
 * Detect warm spells: 3+ consecutive days with daily max temperature >= 30°C.
 */
function detectHeatWavesFromData(data: OpenMeteoHistoricalResponse) {
  if (!data.daily?.temperature_2m_max || !data.daily?.time) {
    return [];
  }

  const events: any[] = [];
  const temps = data.daily.temperature_2m_max;
  const dates = data.daily.time;
  const threshold = 30;

  let currentEvent: any = null;

  const pushCurrent = () => {
    if (currentEvent && currentEvent.days >= 3) {
      events.push({
        id: `heat_wave_${currentEvent.startDate}`,
        type: 'heat_wave',
        severity: getSeverity(currentEvent.maxTemp, threshold, 5),
        startDate: currentEvent.startDate,
        endDate: currentEvent.dates[currentEvent.dates.length - 1],
        duration: currentEvent.days,
        intensity: Math.min(1, (currentEvent.maxTemp - threshold) / 10),
        maxTemperature: currentEvent.maxTemp,
        minTemperature: currentEvent.minTemp,
        averageTemperature: currentEvent.totalTemp / currentEvent.days,
        consecutiveDays: currentEvent.days,
        description: `Warm spell (max ≥${threshold}°C) lasting ${currentEvent.days} days; peak daily max ${currentEvent.maxTemp.toFixed(1)}°C`,
      });
    }
  };

  for (let i = 0; i < temps.length; i++) {
    const temp = temps[i];
    const date = dates[i];
    if (typeof temp !== 'number' || !Number.isFinite(temp)) {
      pushCurrent();
      currentEvent = null;
      continue;
    }

    if (temp >= threshold) {
      if (!currentEvent) {
        currentEvent = {
          startDate: date,
          maxTemp: temp,
          minTemp: temp,
          totalTemp: temp,
          days: 1,
          dates: [date],
        };
      } else {
        currentEvent.days++;
        currentEvent.maxTemp = Math.max(currentEvent.maxTemp, temp);
        currentEvent.minTemp = Math.min(currentEvent.minTemp, temp);
        currentEvent.totalTemp += temp;
        currentEvent.dates.push(date);
      }
    } else {
      pushCurrent();
      currentEvent = null;
    }
  }
  pushCurrent();

  return events;
}

/**
 * Detect cool spells (relevant for Rwanda highlands): 3+ consecutive days with daily min <= 10°C.
 */
function detectColdSpellsFromData(data: OpenMeteoHistoricalResponse) {
  if (!data.daily?.temperature_2m_min || !data.daily?.time) {
    return [];
  }

  const events: any[] = [];
  const temps = data.daily.temperature_2m_min;
  const dates = data.daily.time;
  const threshold = 10;

  let currentEvent: any = null;

  const pushCurrent = () => {
    if (currentEvent && currentEvent.days >= 3) {
      events.push({
        id: `cold_wave_${currentEvent.startDate}`,
        type: 'cold_wave',
        severity: getSeverity(threshold, currentEvent.minTemp, 5),
        startDate: currentEvent.startDate,
        endDate: currentEvent.dates[currentEvent.dates.length - 1],
        duration: currentEvent.days,
        intensity: Math.min(1, (threshold - currentEvent.minTemp) / 10),
        minTemperature: currentEvent.minTemp,
        maxTemperature: currentEvent.maxTemp,
        averageTemperature: currentEvent.totalTemp / currentEvent.days,
        consecutiveDays: currentEvent.days,
        description: `Cool spell (min ≤${threshold}°C) lasting ${currentEvent.days} days; minimum ${currentEvent.minTemp.toFixed(1)}°C`,
      });
    }
  };

  for (let i = 0; i < temps.length; i++) {
    const temp = temps[i];
    const date = dates[i];
    if (typeof temp !== 'number' || !Number.isFinite(temp)) {
      pushCurrent();
      currentEvent = null;
      continue;
    }

    if (temp <= threshold) {
      if (!currentEvent) {
        currentEvent = {
          startDate: date,
          minTemp: temp,
          maxTemp: temp,
          totalTemp: temp,
          days: 1,
          dates: [date],
        };
      } else {
        currentEvent.days++;
        currentEvent.minTemp = Math.min(currentEvent.minTemp, temp);
        currentEvent.maxTemp = Math.max(currentEvent.maxTemp, temp);
        currentEvent.totalTemp += temp;
        currentEvent.dates.push(date);
      }
    } else {
      pushCurrent();
      currentEvent = null;
    }
  }
  pushCurrent();

  return events;
}

/**
 * Detect dry 30-day windows: 30 complete daily observations with cumulative rainfall < 30 mm.
 */
function detectDroughtsFromData(data: OpenMeteoHistoricalResponse) {
  if (!data.daily?.precipitation_sum || !data.daily?.time) {
    return [];
  }

  const events: any[] = [];
  const precip = data.daily.precipitation_sum;
  const dates = data.daily.time;
  const windowSize = 30;
  const threshold = 30; // mm per 30 days

  for (let i = windowSize; i <= precip.length; i++) {
    const windowPrecip = precip.slice(i - windowSize, i);
    if (!windowPrecip.every((val): val is number => typeof val === 'number' && Number.isFinite(val) && val >= 0)) {
      continue;
    }

    const totalPrecip = windowPrecip.reduce((sum, val) => sum + val, 0);
    if (totalPrecip < threshold) {
      events.push({
        id: `drought_${dates[i - windowSize]}`,
        type: 'drought',
        severity: getSeverity(threshold, totalPrecip, 20),
        startDate: dates[i - windowSize],
        endDate: dates[i - 1],
        duration: windowSize,
        intensity: Math.min(1, (threshold - totalPrecip) / threshold),
        precipitationDeficit: Number((threshold - totalPrecip).toFixed(1)),
        description: `Low-rainfall 30-day window: ${totalPrecip.toFixed(1)} mm total (<${threshold} mm threshold)`,
      });
    }
  }

  return deduplicateEvents(events);
}

/**
 * Detect heavy daily rainfall exceedances (>= 50 mm/day).
 * Reports meteorological precipitation exceedance only — not hydraulic flood depth or return period.
 */
function detectFloodsFromData(data: OpenMeteoHistoricalResponse) {
  if (!data.daily?.precipitation_sum || !data.daily?.time) {
    return [];
  }

  const events: any[] = [];
  const precip = data.daily.precipitation_sum;
  const dates = data.daily.time;
  const threshold = 50; // mm/day

  let currentEvent: any = null;

  const pushCurrent = () => {
    if (currentEvent && currentEvent.totalPrecip >= threshold) {
      events.push({
        id: `flood_${currentEvent.startDate}`,
        type: 'flood',
        severity: getSeverity(currentEvent.peakIntensity, threshold, 50),
        startDate: currentEvent.startDate,
        endDate: currentEvent.dates[currentEvent.dates.length - 1],
        duration: currentEvent.days,
        intensity: Math.min(1, currentEvent.peakIntensity / 150),
        precipitationTotal: Number(currentEvent.totalPrecip.toFixed(1)),
        description: `Heavy daily rainfall exceedance (≥${threshold} mm/day): ${currentEvent.totalPrecip.toFixed(1)} mm over ${currentEvent.days} day(s), peak ${currentEvent.peakIntensity.toFixed(1)} mm/day`,
      });
    }
  };

  for (let i = 0; i < precip.length; i++) {
    const rain = precip[i];
    const date = dates[i];
    if (typeof rain !== 'number' || !Number.isFinite(rain) || rain < 0) {
      pushCurrent();
      currentEvent = null;
      continue;
    }

    if (rain >= threshold) {
      if (!currentEvent) {
        currentEvent = {
          startDate: date,
          peakIntensity: rain,
          totalPrecip: rain,
          days: 1,
          dates: [date],
        };
      } else {
        currentEvent.days++;
        currentEvent.peakIntensity = Math.max(currentEvent.peakIntensity, rain);
        currentEvent.totalPrecip += rain;
        currentEvent.dates.push(date);
      }
    } else {
      pushCurrent();
      currentEvent = null;
    }
  }
  pushCurrent();

  return events;
}

/**
 * Detect moderate-to-heavy daily rainfall events (25 to <50 mm/day).
 */
function detectHeavyRainFromData(data: OpenMeteoHistoricalResponse) {
  if (!data.daily?.precipitation_sum || !data.daily?.time) {
    return [];
  }

  const events: any[] = [];
  const precip = data.daily.precipitation_sum;
  const dates = data.daily.time;
  const threshold = 25;

  for (let i = 0; i < precip.length; i++) {
    const rain = precip[i];
    if (typeof rain !== 'number' || !Number.isFinite(rain) || rain < 0) continue;

    if (rain >= threshold && rain < 50) {
      events.push({
        id: `heavy_rain_${dates[i]}`,
        type: 'precipitation',
        severity: getSeverity(rain, threshold, 25),
        startDate: dates[i],
        endDate: dates[i],
        duration: 1,
        intensity: Math.min(1, rain / 75),
        precipitationTotal: Number(rain.toFixed(1)),
        description: `Heavy daily rainfall of ${rain.toFixed(1)} mm/day (25–50 mm/day band)`,
      });
    }
  }

  return events;
}

function getSeverity(value: number, threshold: number, range: number): string {
  const normalized = (value - threshold) / range;
  if (normalized >= 1.5) return 'extreme';
  if (normalized >= 1.0) return 'high';
  if (normalized >= 0.5) return 'moderate';
  return 'low';
}

function deduplicateEvents(events: any[]): any[] {
  const uniqueEvents: any[] = [];

  for (const event of events) {
    const overlap = uniqueEvents.find((e) => {
      const eStart = new Date(e.startDate).getTime();
      const eEnd = new Date(e.endDate).getTime();
      const eventStart = new Date(event.startDate).getTime();
      const eventEnd = new Date(event.endDate).getTime();

      return eventStart <= eEnd && eventEnd >= eStart;
    });

    if (!overlap) {
      uniqueEvents.push(event);
    } else if (event.intensity > overlap.intensity) {
      const index = uniqueEvents.indexOf(overlap);
      uniqueEvents[index] = event;
    }
  }

  return uniqueEvents;
}

/**
 * Get current weather conditions from Open-Meteo Forecast API.
 * Missing values remain null so unavailable readings never trigger false alerts.
 */
export async function getCurrentWeather(lat: number, lon: number) {
  const data = await fetchWeatherForecast({
    latitude: lat,
    longitude: lon,
    hourly: ['temperature_2m', 'precipitation', 'relative_humidity_2m'],
  });

  const temp = data.current_weather?.temperature;
  const precip = data.hourly?.precipitation?.[0];
  const humidity = data.hourly?.relative_humidity_2m?.[0];

  return {
    temperature: typeof temp === 'number' && Number.isFinite(temp) ? temp : null,
    precipitation: typeof precip === 'number' && Number.isFinite(precip) ? precip : null,
    humidity: typeof humidity === 'number' && Number.isFinite(humidity) ? humidity : null,
    soilMoisture: null as number | null,
    coordinates: { lat, lon },
  };
}
