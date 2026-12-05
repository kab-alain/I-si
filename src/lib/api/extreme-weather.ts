/**
 * Extreme Weather Threshold Exceedances API
 *
 * Detects threshold exceedances from Open-Meteo Historical Archive (reanalysis)
 * and evaluates current Open-Meteo forecast readings only when finite values exist.
 * Does not synthesize return periods, flood depths, affected areas or confidence scores.
 */

export interface ExtremeWeatherEvent {
  precipitationDeficit?: number;
  precipitationTotal?: number;
  peakIntensity?: number;
  returnPeriod?: number;
  maxWindSpeed?: number;
  averageWindSpeed?: number;
  category?: string;
  averageTemperature?: number;
  maxTemperature?: number;
  minTemperature?: number;
  heatIndex?: number;
  soilMoistureDeficit?: number;
  vegetationStress?: number;
  id: string;
  type: 'heat_wave' | 'cold_wave' | 'drought' | 'flood' | 'storm' | 'wind' | 'precipitation';
  severity: 'low' | 'moderate' | 'high' | 'extreme';
  startDate: string;
  endDate: string;
  duration: number; // days
  intensity: number; // 0-1 scale
  affectedArea?: number; // km² (omitted when unmeasured)
  coordinates?: {
    lat: number;
    lon: number;
  };
  description: string;
  impacts?: {
    agricultural: number;
    infrastructure: number;
    health: number;
    economic: number;
  };
  thresholds?: {
    parameter: string;
    value: number;
    unit: string;
    threshold: number;
    exceeded: boolean;
  }[];
}

export interface ExtremeWeatherResponse {
  coordinates: {
    lat: number;
    lon: number;
  };
  timeRange: {
    start: string;
    end: string;
  };
  events: ExtremeWeatherEvent[];
  summary: {
    totalEvents: number;
    eventsByType: Record<string, number>;
    eventsBySeverity: Record<string, number>;
    averageDuration: number;
    totalImpact: number;
  };
  alerts: WeatherAlert[];
  metadata: {
    status: 'available' | 'unavailable';
    dataSource: string;
    lastUpdated: string;
    confidence: number | null;
    limitations: string;
  };
}

export interface WeatherAlert {
  id: string;
  type: 'warning' | 'watch' | 'advisory' | 'outlook';
  severity: 'low' | 'moderate' | 'high' | 'extreme';
  event: string;
  description: string;
  issuedAt: string;
  expiresAt: string;
  coordinates: {
    lat: number;
    lon: number;
  };
  recommendations: string[];
}

export interface CurrentConditionsInput {
  temperature: number | null;
  precipitation: number | null;
  humidity?: number | null;
  soilMoisture?: number | null;
  coordinates: { lat: number; lon: number };
}

/**
 * Generate indicative threshold alerts only from finite, available measurements.
 * Missing (null/NaN) fields never trigger alerts.
 */
export function generateWeatherAlerts(currentConditions: CurrentConditionsInput): WeatherAlert[] {
  const alerts: WeatherAlert[] = [];

  if (
    typeof currentConditions.temperature === 'number' &&
    Number.isFinite(currentConditions.temperature) &&
    currentConditions.temperature > 35
  ) {
    alerts.push({
      id: `heat_alert_${Date.now()}`,
      type: 'advisory',
      severity: 'high',
      event: 'High Temperature Exceedance',
      description: `Open-Meteo current air temperature reading is ${currentConditions.temperature.toFixed(1)}°C (>35°C threshold).`,
      issuedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      coordinates: currentConditions.coordinates,
      recommendations: [
        'Verify with Meteo Rwanda official weather bulletins.',
        'Monitor heat-sensitive crops and outdoor exposure.',
      ],
    });
  }

  if (
    typeof currentConditions.precipitation === 'number' &&
    Number.isFinite(currentConditions.precipitation) &&
    currentConditions.precipitation > 50
  ) {
    alerts.push({
      id: `flood_alert_${Date.now()}`,
      type: 'advisory',
      severity: 'high',
      event: 'Heavy Hourly Precipitation Exceedance',
      description: `Open-Meteo precipitation reading is ${currentConditions.precipitation.toFixed(1)} mm (>50 mm threshold).`,
      issuedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString(),
      coordinates: currentConditions.coordinates,
      recommendations: [
        'Consult official Meteo Rwanda and disaster-management guidance.',
        'Check drainage and flood-prone corridors locally.',
      ],
    });
  }

  return alerts;
}

/**
 * Fetch threshold exceedances from Open-Meteo Historical Archive.
 */
export async function fetchExtremeWeatherEvents(
  lat: number,
  lon: number,
  startDate: string,
  endDate: string
): Promise<ExtremeWeatherResponse> {
  try {
    const { detectExtremeWeatherEvents, getCurrentWeather } = await import('./open-meteo');

    const detectedEvents = await detectExtremeWeatherEvents(lat, lon, startDate, endDate);

    const allEvents: ExtremeWeatherEvent[] = [
      ...detectedEvents.heatWaves,
      ...detectedEvents.coldSpells,
      ...detectedEvents.droughts,
      ...detectedEvents.floods,
      ...detectedEvents.heavyRain,
    ];

    const totalEvents = allEvents.length;

    const eventsByType: Record<string, number> = {};
    allEvents.forEach(event => {
      eventsByType[event.type] = (eventsByType[event.type] || 0) + 1;
    });

    const eventsBySeverity: Record<string, number> = {};
    allEvents.forEach(event => {
      eventsBySeverity[event.severity] = (eventsBySeverity[event.severity] || 0) + 1;
    });

    const averageDuration =
      totalEvents > 0
        ? allEvents.reduce((sum, event) => sum + event.duration, 0) / totalEvents
        : 0;

    const totalImpact =
      totalEvents > 0
        ? allEvents.reduce((sum, event) => sum + (event.intensity || 0), 0) / totalEvents
        : 0;

    let alerts: WeatherAlert[] = [];
    try {
      const currentWeather = await getCurrentWeather(lat, lon);
      alerts = generateWeatherAlerts(currentWeather);
    } catch {
      alerts = [];
    }

    return {
      coordinates: { lat, lon },
      timeRange: { start: startDate, end: endDate },
      events: allEvents,
      summary: {
        totalEvents,
        eventsByType,
        eventsBySeverity,
        averageDuration,
        totalImpact,
      },
      alerts,
      metadata: {
        status: 'available',
        dataSource: 'Open-Meteo Historical Weather Archive (ERA5 / IFS reanalysis)',
        lastUpdated: new Date().toISOString(),
        confidence: null,
        limitations:
          'Gridded reanalysis threshold exceedances (daily max ≥30°C for 3+ days, daily min ≤10°C for 3+ days, daily rain ≥25 mm or ≥50 mm, 30-day rain <30 mm). Not verified disaster loss or hydraulic flood records.',
      },
    };
  } catch (error) {
    console.error('[Extreme Weather] Error fetching events:', error);

    return {
      coordinates: { lat, lon },
      timeRange: { start: startDate, end: endDate },
      events: [],
      summary: {
        totalEvents: 0,
        eventsByType: {},
        eventsBySeverity: {},
        averageDuration: 0,
        totalImpact: 0,
      },
      alerts: [],
      metadata: {
        status: 'unavailable',
        dataSource: 'Open-Meteo Historical Weather Archive (Unavailable)',
        lastUpdated: new Date().toISOString(),
        confidence: null,
        limitations: 'Provider request failed or timed out; no threshold exceedances could be evaluated.',
      },
    };
  }
}
