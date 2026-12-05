import axios from 'axios';

// Environment variables for Sentinel Hub configuration
const SENTINEL_HUB_INSTANCE_ID = process.env.NEXT_PUBLIC_SENTINEL_HUB_INSTANCE_ID;

// Pre-configured layer IDs (optional - for WMTS approach)
const SENTINEL_NDVI_LAYER_ID = process.env.NEXT_PUBLIC_SENTINEL_NDVI_LAYER_ID;
const SENTINEL_FLOOD_LAYER_ID = process.env.NEXT_PUBLIC_SENTINEL_FLOOD_LAYER_ID;
const SENTINEL_MOISTURE_LAYER_ID = process.env.NEXT_PUBLIC_SENTINEL_MOISTURE_LAYER_ID;
const SENTINEL_NDWI_LAYER_ID = process.env.NEXT_PUBLIC_SENTINEL_NDWI_LAYER_ID;
const SENTINEL_FALSE_COLOR_LAYER_ID = process.env.NEXT_PUBLIC_SENTINEL_FALSE_COLOR_LAYER_ID;

/**
 * Sentinel Hub API Client
 * 
 * EVALSCRIPTS DOCUMENTATION:
 * 
 * 1. NDVI (Sentinel-2 L2A): (B08 - B04) / (B08 + B04)
 *    - Color: Red (stressed) → Green (healthy vegetation)
 *    - Range: -1 to 1, typical: 0.1-0.8
 * 
 * 2. Moisture Index/MSI (Sentinel-2 L2A): (B8A - B11) / (B8A + B11)
 *    - Color: Red (dry) → Green (wet)
 *    - Range: -1 to 1, higher values = drier soil
 * 
 * 3. NDWI (Sentinel-2 L2A): (B03 - B08) / (B03 + B08)
 *    - Color: Blue (water) → Brown (land)
 *    - Range: -1 to 1, higher values = more water
 * 
 * 4. Flood Detection (Sentinel-1 GRD): 1.5 * (VV - VH)
 *    - Color: Blue (flooded) → Gray (land)
 *    - Uses VV/VH backscatter difference
 * 
 * 5. False Color (Sentinel-2 L2A): NIR-Red-Green composite
 *    - Color: Red (vegetation), Blue (urban), Green (water)
 *    - Bands: B08 (NIR), B04 (Red), B03 (Green)
 */
export class SentinelHubAPI {
  private instanceId: string;
  private ndviLayerId: string;
  private floodLayerId: string;
  private moistureLayerId: string;
  private ndwiLayerId: string;
  private falseColorLayerId: string;
  isMoistureConfigured: any;

  constructor() {
    this.instanceId = SENTINEL_HUB_INSTANCE_ID || '';
    this.ndviLayerId = SENTINEL_NDVI_LAYER_ID || '';
    this.floodLayerId = SENTINEL_FLOOD_LAYER_ID || '';
    this.moistureLayerId = SENTINEL_MOISTURE_LAYER_ID || '';
    this.ndwiLayerId = SENTINEL_NDWI_LAYER_ID || '';
    this.falseColorLayerId = SENTINEL_FALSE_COLOR_LAYER_ID || '';
  }

  private async processRequest(product: string, bbox: number[], timeRange?: string): Promise<Blob> {
    const response = await axios.post('/api/proxy/sentinel-hub', { product, bbox, timeRange }, {
      responseType: 'blob', timeout: 45000,
    });
    return response.data;
  }

  // =============================================================================
  // PROCESS API METHODS (for dynamic data processing)
  // =============================================================================

  /**
   * Get NDVI (Normalized Difference Vegetation Index) data
   * Uses Sentinel-2 L2A bands B08 (NIR) and B04 (Red)
   * Formula: (B08 - B04) / (B08 + B04)
   */
  getNDVIData(bbox: number[], timeRange?: string) {
    return this.processRequest('ndvi', bbox, timeRange);
  }

  /**
   * Get Moisture Index (MSI) data
   * Uses Sentinel-2 L2A bands B8A (NIR) and B11 (SWIR)
   * Formula: (B8A - B11) / (B8A + B11)
   */
  getMoistureIndexData(bbox: number[], timeRange?: string) {
    return this.processRequest('moisture', bbox, timeRange);
  }

  /**
   * Get NDWI (Normalized Difference Water Index) data
   * Uses Sentinel-2 L2A bands B03 (Green) and B08 (NIR)
   * Formula: (B03 - B08) / (B03 + B08)
   */
  getNDWIData(bbox: number[], timeRange?: string) {
    return this.processRequest('ndwi', bbox, timeRange);
  }

  /**
   * Get Flood Detection data using Sentinel-1 SAR
   * Uses Sentinel-1 GRD bands VV and VH
   * Formula: 1.5 * (VV - VH)
   */
  getFloodDetectionData(bbox: number[], timeRange?: string) {
    return this.processRequest('flood', bbox, timeRange);
  }

  /**
   * Get False Color Agriculture data
   * Uses Sentinel-2 L2A bands B08 (NIR), B04 (Red), B03 (Green)
   * NIR-Red-Green composite for enhanced vegetation visualization
   */
  getFalseColorData(bbox: number[], timeRange?: string) {
    return this.processRequest('falseColor', bbox, timeRange);
  }

  // =============================================================================
  // WMTS TILE URL METHODS (for pre-configured layers)
  // =============================================================================

  /**
   * Get WMTS tile URL for NDVI layer (pre-configured)
   * Requires NEXT_PUBLIC_SENTINEL_NDVI_LAYER_ID in environment
   */
  getNDVITileURL(): string {
    if (!this.instanceId || !this.ndviLayerId) {
      console.warn('NDVI layer not configured. Please set NEXT_PUBLIC_SENTINEL_NDVI_LAYER_ID');
      return '';
    }

    const wmtsBaseURL = 'https://services.sentinel-hub.com/ogc/wmts';
    return `${wmtsBaseURL}/${this.instanceId}?layer=${this.ndviLayerId}&tilematrixset=PopularWebMercator256&Service=WMTS&Request=GetTile&Version=1.0.0&Format=image%2Fpng&TileMatrix={z}&TileCol={x}&TileRow={y}&time=2023-01-01/2024-12-31`;
  }

  /**
   * Get WMTS tile URL for Moisture Index layer (pre-configured)
   * Requires NEXT_PUBLIC_SENTINEL_MOISTURE_LAYER_ID in environment
   */
  getMoistureIndexTileURL(): string {
    if (!this.instanceId || !this.moistureLayerId) {
      console.warn('Moisture Index layer not configured. Please set NEXT_PUBLIC_SENTINEL_MOISTURE_LAYER_ID');
      return '';
    }

    const wmtsBaseURL = 'https://services.sentinel-hub.com/ogc/wmts';
    return `${wmtsBaseURL}/${this.instanceId}?layer=${this.moistureLayerId}&tilematrixset=PopularWebMercator256&Service=WMTS&Request=GetTile&Version=1.0.0&Format=image%2Fpng&TileMatrix={z}&TileCol={x}&TileRow={y}&time=2023-01-01/2024-12-31`;
  }

  /**
   * Get WMTS tile URL for NDWI layer (pre-configured)
   * Requires NEXT_PUBLIC_SENTINEL_NDWI_LAYER_ID in environment
   */
  getNDWITileURL(): string {
    if (!this.instanceId || !this.ndwiLayerId) {
      console.warn('NDWI layer not configured. Please set NEXT_PUBLIC_SENTINEL_NDWI_LAYER_ID');
      return '';
    }

    const wmtsBaseURL = 'https://services.sentinel-hub.com/ogc/wmts';
    return `${wmtsBaseURL}/${this.instanceId}?layer=${this.ndwiLayerId}&tilematrixset=PopularWebMercator256&Service=WMTS&Request=GetTile&Version=1.0.0&Format=image%2Fpng&TileMatrix={z}&TileCol={x}&TileRow={y}&time=2023-01-01/2024-12-31`;
  }

  /**
   * Get WMTS tile URL for Flood Detection layer (pre-configured)
   * Requires NEXT_PUBLIC_SENTINEL_FLOOD_LAYER_ID in environment
   */
  getFloodTileURL(): string {
    if (!this.instanceId || !this.floodLayerId) {
      console.warn('Flood Detection layer not configured. Please set NEXT_PUBLIC_SENTINEL_FLOOD_LAYER_ID');
      return '';
    }

    const wmtsBaseURL = 'https://services.sentinel-hub.com/ogc/wmts';
    return `${wmtsBaseURL}/${this.instanceId}?layer=${this.floodLayerId}&tilematrixset=PopularWebMercator256&Service=WMTS&Request=GetTile&Version=1.0.0&Format=image%2Fpng&TileMatrix={z}&TileCol={x}&TileRow={y}&time=2023-01-01/2024-12-31`;
  }

  /**
   * Get WMTS tile URL for False Color layer (pre-configured)
   * Requires NEXT_PUBLIC_SENTINEL_FALSE_COLOR_LAYER_ID in environment
   */
  getFalseColorTileURL(): string {
    if (!this.instanceId || !this.falseColorLayerId) {
      console.warn('False Color layer not configured. Please set NEXT_PUBLIC_SENTINEL_FALSE_COLOR_LAYER_ID');
      return '';
    }

    const wmtsBaseURL = 'https://services.sentinel-hub.com/ogc/wmts';
    return `${wmtsBaseURL}/${this.instanceId}?layer=${this.falseColorLayerId}&tilematrixset=PopularWebMercator256&Service=WMTS&Request=GetTile&Version=1.0.0&Format=image%2Fpng&TileMatrix={z}&TileCol={x}&TileRow={y}&time=2023-01-01/2024-12-31`;
  }

  // =============================================================================
  // CONFIGURATION CHECK METHODS
  // =============================================================================

  /**
   * Check if Sentinel Hub is properly configured
   */
  isConfigured(): boolean {
    return !!this.instanceId;
  }

  /**
   * Check if specific layer is configured
   */
  isLayerConfigured(layerId: string): boolean {
    switch (layerId) {
      case 'ndvi':
        return !!(this.instanceId && this.ndviLayerId);
      case 'moisture':
        return !!(this.instanceId && this.moistureLayerId);
      case 'ndwi':
        return !!(this.instanceId && this.ndwiLayerId);
      case 'flood':
        return !!(this.instanceId && this.floodLayerId);
      case 'false-color':
        return !!(this.instanceId && this.falseColorLayerId);
      default:
        return false;
    }
  }

  // =============================================================================
  // LEGACY COMPATIBILITY METHODS
  // =============================================================================

  /**
   * Legacy method for backward compatibility
   * @deprecated Use getNDVIData() instead
   */
  async getVegetationHealth(bbox: [number, number, number, number], time: string) {
    return this.getNDVIData(bbox, time);
  }

  /**
   * Legacy method for backward compatibility
   * @deprecated Use getNDVITileURL() instead
   */
  getXYZTileURL(): string {
    return this.getNDVITileURL();
  }
}

export const sentinelHubAPI = new SentinelHubAPI();

/**
 * =============================================================================
 * DOCUMENTATION
 * =============================================================================
 * 
 * API USAGE:
 * 
 * 1. PROCESS API (Dynamic Processing):
 *    - Use for real-time data processing with custom evalscripts
 *    - Requires authentication token
 *    - Slower but more flexible
 *    - Example: const result = await sentinelHubAPI.getMoistureIndexData([-2, 29, -1.5, 30]);
 * 
 * 2. WMTS API (Pre-configured Layers):
 *    - Use for pre-configured layers in Sentinel Hub dashboard
 *    - Faster tile serving
 *    - Requires layer IDs in environment variables
 *    - Example: const tileURL = sentinelHubAPI.getNDVITileURL();
 * 
 * ENVIRONMENT SETUP:
 * 
 * Required:
 * - NEXT_PUBLIC_SENTINEL_HUB_INSTANCE_ID
 * 
 * Optional (for WMTS):
 * - NEXT_PUBLIC_SENTINEL_NDVI_LAYER_ID
 * - NEXT_PUBLIC_SENTINEL_MOISTURE_LAYER_ID
 * - NEXT_PUBLIC_SENTINEL_NDWI_LAYER_ID
 * - NEXT_PUBLIC_SENTINEL_FLOOD_LAYER_ID
 * - NEXT_PUBLIC_SENTINEL_FALSE_COLOR_LAYER_ID
 * 
 * SENTINEL HUB DASHBOARD SETUP:
 * 
 * 1. Go to https://apps.sentinel-hub.com/dashboard/#/configurations
 * 2. Create new configuration for each layer
 * 3. Add the evalscript from the documentation above
 * 4. Copy the layer ID to your .env.local file
 * 
 * LAYER SPECIFICATIONS:
 * 
 * - NDVI: Sentinel-2 L2A, bands B08, B04
 * - Moisture Index: Sentinel-2 L2A, bands B8A, B11  
 * - NDWI: Sentinel-2 L2A, bands B03, B08
 * - Flood Detection: Sentinel-1 GRD, bands VV, VH
 * - False Color: Sentinel-2 L2A, bands B08, B04, B03
 * 
 * =============================================================================
 */