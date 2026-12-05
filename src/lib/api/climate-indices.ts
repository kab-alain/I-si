/**
 * Climate Indices API
 *
 * Standardized drought indices (SPI, SPEI, PDSI) require a multi-decade (>=30-year)
 * monthly climatological distribution fit (e.g., Gamma / Log-Logistic) and cannot be
 * validly substituted with short rolling daily z-scores. Until that reference pipeline
 * is implemented, SPI/SPEI/PDSI return empty arrays with explicit unavailability metadata.
 */

export interface ClimateIndexData {
  date: string;
  value: number;
  category: string;
  description: string;
}

export interface SPIData extends ClimateIndexData {
  timescale: 1 | 3 | 6 | 9 | 12 | 24;
}

export interface SPEIData extends ClimateIndexData {
  timescale: 1 | 3 | 6 | 9 | 12 | 24;
}

export type PDSIData = ClimateIndexData;

export interface HeatIndexData extends ClimateIndexData {
  temperature: number;
  humidity: number;
  feelsLike: number;
}

export interface WindChillData extends ClimateIndexData {
  temperature: number;
  windSpeed: number;
  feelsLike: number;
}

export interface ClimateIndicesResponse {
  coordinates: {
    lat: number;
    lon: number;
  };
  timeRange: {
    start: string;
    end: string;
  };
  spi: SPIData[];
  spei: SPEIData[];
  pdsi: PDSIData[];
  heatIndex: HeatIndexData[];
  windChill: WindChillData[];
  metadata: {
    status: 'unavailable';
    calculationMethod: string;
    dataSource: string;
    lastUpdated: string;
  };
}

export async function fetchClimateIndices(
  lat: number,
  lon: number,
  startDate: string,
  endDate: string
): Promise<ClimateIndicesResponse> {
  return {
    coordinates: { lat, lon },
    timeRange: { start: startDate, end: endDate },
    spi: [],
    spei: [],
    pdsi: [],
    heatIndex: [],
    windChill: [],
    metadata: {
      status: 'unavailable',
      calculationMethod:
        'Unavailable: Standardized SPI, SPEI and PDSI require a multi-decade (>=30-year) monthly reference distribution rather than short daily z-scores.',
      dataSource: 'Not computed in Phase 3 (see Current Assessment for 30-day NASA POWER 1991–2020 screening)',
      lastUpdated: new Date().toISOString(),
    },
  };
}
