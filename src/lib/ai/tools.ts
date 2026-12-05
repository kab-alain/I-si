import { tool, zodSchema } from 'ai';
import { z } from 'zod';
import { nasaPowerAPI } from '../api/nasa-power';
import { terrainContext } from '../data/terrain-context';
import { locationAssessment } from '../server/location-assessment';
import { locationPrediction } from '../server/location-prediction';
import { resolveLocation, getAllLocations } from '../context/location-resolver';

/**
 * AI Tools — grounded environmental data retrieval with explicit units, provenance and null handling.
 */

export const resolveLocationQuery = tool({
  description: 'Resolve Rwanda location names (all 30 ADM2 districts, major towns/aliases, 5 provinces, or regions) to verified WGS84 coordinates. Use this when user mentions a place name instead of coordinates.',
  inputSchema: zodSchema(z.object({
    locationQuery: z.string().describe('Rwanda district, town, province, or region name (e.g., "Nyarugenge", "Kigali", "Huye", "Rubavu", "Nyagatare", "Eastern Province")'),
  })),
  execute: async ({ locationQuery }) => {
    const result = resolveLocation(locationQuery);

    if (result.found && result.location) {
      return {
        success: true,
        location: result.location,
        name: result.name,
        province: result.province ?? null,
        type: result.type,
        confidence: result.confidence,
        message: `Resolved "${locationQuery}" to ${result.name}${result.province ? ` (${result.province})` : ''} at coordinates ${result.location.lat.toFixed(4)}°, ${result.location.lon.toFixed(4)}°`,
        suggestion: result.suggestion,
      };
    }

    const locations = getAllLocations();
    return {
      success: false,
      alternatives: locations.districts.slice(0, 6).map(d => d.name),
      message: `Could not find location "${locationQuery}". Try any of Rwanda's 30 ADM2 districts (e.g., ${locations.districts.slice(0, 6).map(d => d.name).join(', ')}).`,
      suggestion: result.suggestion,
    };
  },
});

export const getRainfallData = tool({
  description: 'Get daily rainfall estimates (PRECTOTCORR, mm/day, Local Solar Time) for a Rwanda location and date range using NASA POWER (0.5° × 0.625° grid).',
  inputSchema: zodSchema(z.object({
    latitude: z.number().min(-2.9).max(-1.0).describe('Latitude in Rwanda (-2.9 to -1.0)'),
    longitude: z.number().min(28.7).max(31.0).describe('Longitude in Rwanda (28.7 to 31.0)'),
    startDate: z.string().describe('Start date in YYYYMMDD format'),
    endDate: z.string().describe('End date in YYYYMMDD format'),
  })),
  execute: async ({ latitude, longitude, startDate, endDate }) => {
    const data = await nasaPowerAPI.getRainfallData(latitude, longitude, startDate, endDate);

    if (!data) {
      return { error: 'Failed to fetch rainfall data from NASA POWER API' };
    }

    const fillValue = typeof (data as { header?: { fill_value?: number } }).header?.fill_value === 'number'
      ? (data as { header?: { fill_value?: number } }).header!.fill_value
      : -999;
    const rawData = data.properties?.parameter?.PRECTOTCORR || {};
    const totalRequestedDays = Object.keys(rawData).length;

    const dailyDataWithDates = Object.entries(rawData)
      .filter(([, value]) => typeof value === 'number' && Number.isFinite(value) && value !== fillValue && value >= 0 && value <= 2000)
      .map(([date, value]) => ({
        date,
        value: value as number,
      }));

    if (dailyDataWithDates.length === 0) {
      return { error: 'No valid rainfall observations available for this location and date range (all values missing or fill-value).' };
    }

    const values = dailyDataWithDates.map(d => d.value);
    const total = values.reduce((sum, val) => sum + val, 0);
    const average = total / values.length;
    const recent7Days = values.slice(-7);
    const recent7DaysAvg =
      recent7Days.length === 7
        ? `${(recent7Days.reduce((sum, val) => sum + val, 0) / 7).toFixed(2)} mm/day`
        : 'Unavailable (fewer than 7 valid days)';

    return {
      location: { latitude, longitude },
      period: { startDate, endDate },
      coveredDates: { from: dailyDataWithDates[0].date, to: dailyDataWithDates[dailyDataWithDates.length - 1].date },
      totalRainfall: total.toFixed(1) + ' mm',
      averageDaily: average.toFixed(2) + ' mm/day',
      recent7DaysAverage: recent7DaysAvg,
      dataPoints: values.length,
      missingDays: Math.max(0, totalRequestedDays - values.length),
      dailyValues: values.slice(-30),
      dailyData: dailyDataWithDates.slice(-30),
      source: 'NASA POWER daily (MERRA-2 / GEOS-IT, Local Solar Time)',
      resolution: '0.5° latitude × 0.625° longitude (~55 × 69 km)',
      units: 'mm/day',
    };
  },
});

export const getTemperatureData = tool({
  description: 'Get daily 2-meter temperature estimates (T2M, T2M_MAX, T2M_MIN in °C, Local Solar Time) for a Rwanda location using NASA POWER (0.5° × 0.625° grid).',
  inputSchema: zodSchema(z.object({
    latitude: z.number().min(-2.9).max(-1.0).describe('Latitude in Rwanda (-2.9 to -1.0)'),
    longitude: z.number().min(28.7).max(31.0).describe('Longitude in Rwanda (28.7 to 31.0)'),
    startDate: z.string().describe('Start date in YYYYMMDD format'),
    endDate: z.string().describe('End date in YYYYMMDD format'),
  })),
  execute: async ({ latitude, longitude, startDate, endDate }) => {
    const data = await nasaPowerAPI.getTemperatureData(latitude, longitude, startDate, endDate);

    if (!data) {
      return { error: 'Failed to fetch temperature data from NASA POWER API' };
    }

    const fillValue = typeof (data as { header?: { fill_value?: number } }).header?.fill_value === 'number'
      ? (data as { header?: { fill_value?: number } }).header!.fill_value
      : -999;

    const cleanSeries = (series?: Record<string, number>) =>
      Object.entries(series || {})
        .filter(([, v]) => typeof v === 'number' && Number.isFinite(v) && v !== fillValue && v >= -90 && v <= 60)
        .map(([date, value]) => ({ date, value }));

    const t2m = cleanSeries(data.properties?.parameter?.T2M);
    const t2mMax = cleanSeries(data.properties?.parameter?.T2M_MAX);
    const t2mMin = cleanSeries(data.properties?.parameter?.T2M_MIN);

    if (t2m.length === 0) {
      return { error: 'No valid temperature observations available for this location and date range.' };
    }

    const meanTemp = t2m.reduce((s, d) => s + d.value, 0) / t2m.length;

    return {
      location: { latitude, longitude },
      period: { startDate, endDate },
      coveredDates: { from: t2m[0].date, to: t2m[t2m.length - 1].date },
      meanTemperatureC: Number(meanTemp.toFixed(2)),
      validDays: t2m.length,
      dailyData: t2m.slice(-30),
      t2mMax: t2mMax.slice(-30),
      t2mMin: t2mMin.slice(-30),
      units: '°C',
      source: 'NASA POWER daily (MERRA-2 / GEOS-IT, Local Solar Time)',
      resolution: '0.5° latitude × 0.625° longitude (~55 × 69 km)',
    };
  },
});

export const getElevationData = tool({
  description: 'Get point elevation and local ~222 m finite-difference slope/aspect for a Rwanda location using Open-Meteo Elevation API (Copernicus DEM GLO-90, ~90 m).',
  inputSchema: zodSchema(z.object({
    latitude: z.number().min(-2.9).max(-1.0).describe('Latitude in Rwanda (-2.9 to -1.0)'),
    longitude: z.number().min(28.7).max(31.0).describe('Longitude in Rwanda (28.7 to 31.0)'),
  })),
  execute: async ({ latitude, longitude }) => {
    const data = await terrainContext(latitude, longitude);

    if (!data) {
      return { error: 'Point elevation and terrain gradient unavailable from Open-Meteo Elevation API.' };
    }

    return {
      location: { latitude, longitude },
      elevationM: Math.round(data.elevation),
      slopeDeg: Number(data.slope.toFixed(2)),
      aspectDeg: data.aspect === null ? null : Number(data.aspect.toFixed(1)),
      units: data.units,
      provider: data.provider,
      dataset: data.dataset,
      resolution: data.resolution,
      method: data.method,
      limitations: data.limitations,
    };
  },
});

const assessmentPoint = zodSchema(
  z.object({
    latitude: z.number().min(-2.9).max(-1.0),
    longitude: z.number().min(28.7).max(31.0),
  })
);

async function currentIndicators(latitude: number, longitude: number) {
  const a = await locationAssessment(latitude, longitude);
  if (!a) return { error: 'Outside Rwanda ADM2 district coverage.' };

  return {
    analysisType: a.analysisType,
    status: a.status,
    method: a.method,
    coordinates: { latitude: a.lat, longitude: a.lon },
    coveredDates: { from: a.from, asOf: a.asOf, dataLagDays: a.dataLagDays, isStale: a.isStale },
    physicalHazardScreen: {
      floodScreen0to1: a.flood,
      droughtScreen0to1: a.drought,
      peakDailyRainMm: a.peak,
      weekRainMm: a.rain7,
      monthRainMm: a.rain30,
      expectedMonthRainMm: a.normal30,
      latestMeanTempC: a.temperature,
      temperatureAnomalyC: a.anomaly,
      completeness: { weekRainDays: a.weekRainDays, rainDays30: a.rainDays, tempDays30: a.temperatureDays },
      missingInputs: a.missingInputs,
      source: a.source,
      resolution: a.resolution,
      reference: a.reference,
      referenceMethod: a.referenceMethod,
      units: a.units,
    },
    terrainContext: a.terrain
      ? {
          elevationM: Math.round(a.terrain.elevation),
          slopeDeg: Number(a.terrain.slope.toFixed(2)),
          aspectDeg: a.terrain.aspect === null ? null : Number(a.terrain.aspect.toFixed(1)),
          dataset: a.terrain.dataset,
          resolution: a.terrain.resolution,
          method: a.terrain.method,
        }
      : { status: 'unavailable' },
    spectralContext: a.spectral
      ? {
          status: a.spectralStatus,
          day: a.spectral.day,
          ndvi: Number(a.spectral.ndvi.toFixed(3)),
          ndwi: Number(a.spectral.ndwi.toFixed(3)),
          ndmi: Number(a.spectral.ndmi.toFixed(3)),
          validPixels: a.spectral.validPixels,
          sampleCount: a.spectral.sampleCount,
          dataset: a.spectral.dataset,
        }
      : { status: a.spectralStatus, reason: a.spectralReason },
    historicalDistrictContext: {
      district: a.district.name,
      year: a.district.year,
      exposureIndex: a.district.exposure,
      vulnerabilityIndex: a.district.vulnerability,
      source: a.district.source,
      note: a.district.note,
    },
    limitations: a.limitations,
    interpretation:
      'Provisional, unvalidated physical hazard screens (0–1). Null means required recent observations are missing or stale—never interpret null as low risk. Historical REMA 2018 district indices are separate administrative context.',
  };
}

export const assessFloodRisk = tool({
  description: 'Read the current provisional rainfall-driven flood hazard screen, terrain context, spectral status, and separate REMA 2018 district context for a Rwanda location.',
  inputSchema: assessmentPoint,
  execute: ({ latitude, longitude }) => currentIndicators(latitude, longitude),
});

export const getDroughtRisk = tool({
  description: 'Read current provisional 30-day meteorological drought screening (vs 1991–2020 climatology) and separate REMA 2018 district context for a Rwanda location.',
  inputSchema: assessmentPoint,
  execute: ({ latitude, longitude }) => currentIndicators(latitude, longitude),
});

export const predictFloodRisk = tool({
  description: 'Run the experimental short-term 7-day flood hazard prediction workflow (ISI-flood-predict-7d-v1, analysisType: prediction) using Open-Meteo NWP forecast, antecedent NASA POWER rainfall, 1991–2020 climatology, and contextual GloFAS river discharge & terrain.',
  inputSchema: assessmentPoint,
  execute: async ({ latitude, longitude }) => {
    const p = await locationPrediction(latitude, longitude);
    if (!p) return { error: 'Outside Rwanda ADM2 district coverage.' };
    return {
      analysisType: p.analysisType,
      district: p.district,
      prediction: p.flood,
      interpretation:
        'Experimental short-term 7-day meteorological flood screen (distinct from current assessment and historical REMA 2018 district context). Null means required inputs were unavailable or stale. Not an official Meteo Rwanda flood warning.',
    };
  },
});

export const predictDroughtRisk = tool({
  description: 'Run the experimental medium-term 30-day drought hazard prediction workflow (ISI-drought-predict-30d-v1, analysisType: prediction) with companion 60-day cumulative trajectory, using NASA POWER antecedent drought state, Open-Meteo NWP forecast, 1991–2020 climatology, and contextual ECMWF SEAS5 ensemble.',
  inputSchema: assessmentPoint,
  execute: async ({ latitude, longitude }) => {
    const p = await locationPrediction(latitude, longitude);
    if (!p) return { error: 'Outside Rwanda ADM2 district coverage.' };
    return {
      analysisType: p.analysisType,
      district: p.district,
      prediction: p.drought,
      interpretation:
        'Experimental medium-term 30-day meteorological drought screen and 60-day cumulative trajectory (distinct from current assessment and historical REMA 2018 district context). Null means required inputs were unavailable or stale. Not an official Meteo Rwanda seasonal forecast.',
    };
  },
});

export const getMapView = tool({
  description: 'Get current map view coordinates and zoom level for spatial analysis',
  inputSchema: zodSchema(z.object({
    requestType: z.enum(['current', 'bounds']).describe('Type of map info to retrieve'),
  })),
  execute: async () => {
    return {
      message: 'To access current map view, the AI can request coordinates from the user or use provided coordinates',
      suggestion: 'Ask the user to click a location on the map or provide specific coordinates for analysis',
      rwandaBounds: {
        north: -1.04,
        south: -2.84,
        east: 30.9,
        west: 28.86,
      },
    };
  },
});

export const navigateMap = tool({
  description: 'Request to navigate the map to a specific location with coordinates',
  inputSchema: zodSchema(z.object({
    latitude: z.number().min(-2.9).max(-1.0).describe('Target latitude in Rwanda'),
    longitude: z.number().min(28.7).max(31.0).describe('Target longitude in Rwanda'),
    zoom: z.number().min(7).max(18).optional().describe('Optional zoom level (7-18)'),
  })),
  execute: async ({ latitude, longitude, zoom }) => {
    return {
      action: 'navigate',
      coordinates: { latitude, longitude },
      zoom: zoom || 12,
      message: `Map should navigate to coordinates: ${latitude.toFixed(4)}, ${longitude.toFixed(4)} at zoom level ${zoom || 12}`,
      instructions: 'This tool signals the intent to navigate. The UI should implement the actual navigation.',
    };
  },
});

export const compareLocations = tool({
  description: 'Compare current provisional hazard screening indicators across 2–5 locations in Rwanda',
  inputSchema: zodSchema(z.object({
    locations: z.array(z.object({
      name: z.string(),
      latitude: z.number().min(-2.9).max(-1.0),
      longitude: z.number().min(28.7).max(31.0),
    })).min(2).max(5).describe('Array of 2-5 locations to compare'),
  })),
  execute: async ({ locations }) => {
    const results = await Promise.all(
      locations.map(async loc => ({
        name: loc.name,
        assessment: await currentIndicators(loc.latitude, loc.longitude),
      }))
    );

    return {
      comparison: results,
      summary: `Evaluated current provisional hazard indicators for ${results.length} locations in Rwanda.`,
    };
  },
});

export const formatTabularData = tool({
  description: 'Format climate data into a tabular structure suitable for visualization. Use this after retrieving rainfall, temperature, or other time-series data when the user asks to "visualize", "see a chart/graph", or "plot the data".',
  inputSchema: zodSchema(z.object({
    data: z.array(z.object({
      date: z.string().describe('Date in readable format (e.g., "2025-01-20" or "Jan 20")'),
      value: z.number().describe('Numerical value for this data point'),
      label: z.string().optional().describe('Optional label for this data point'),
    })).min(1).describe('Array of data points with date and value'),
    dataType: z.enum(['rainfall', 'temperature', 'elevation', 'risk', 'other']).describe('Type of data being visualized'),
    title: z.string().describe('Title for the visualization'),
    unit: z.string().optional().describe('Unit of measurement (e.g., "mm", "°C", "m")'),
  })),
  execute: async ({ data, dataType, title, unit }) => {
    const formatDate = (dateStr: string) => {
      if (dateStr.length === 8) {
        const month = dateStr.substring(4, 6);
        const day = dateStr.substring(6, 8);
        return `${month}/${day}`;
      }
      return dateStr;
    };

    const formattedData = data.map(d => ({
      date: formatDate(d.date),
      value: d.value,
      label: d.label,
    }));

    return {
      __type: 'tabular-visualization',
      visualizationType: 'time-series',
      title,
      dataType,
      unit: unit || '',
      headers: ['Date', 'Value'],
      rows: formattedData.map(d => [d.date, d.value, d.label || '']),
      chartConfig: {
        xAxis: 'Date',
        yAxis: 'Value',
        unit: unit || (dataType === 'rainfall' ? 'mm' : dataType === 'temperature' ? '°C' : ''),
      },
      rawData: formattedData,
      metadata: {
        dataPoints: data.length,
        minValue: Math.min(...data.map(d => d.value)),
        maxValue: Math.max(...data.map(d => d.value)),
        avgValue: data.reduce((sum, d) => sum + d.value, 0) / data.length,
      },
    };
  },
});

export const climateTools = {
  resolveLocationQuery,
  getRainfallData,
  getTemperatureData,
  getElevationData,
  assessFloodRisk,
  getDroughtRisk,
  predictFloodRisk,
  predictDroughtRisk,
  getMapView,
  navigateMap,
  compareLocations,
  formatTabularData,
};
