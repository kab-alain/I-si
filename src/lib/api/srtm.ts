/**
 * Compatibility terrain adapter backed by Open-Meteo Elevation API (Copernicus DEM GLO-90, ~90 m).
 * Not SRTM 30 m. Prefer `terrainContext` directly for full provenance and limitations.
 */
import { terrainContext } from '../data/terrain-context';
import type { SRTMParams, SRTMResponse } from '@/types';

export class SRTMAPI {
  async getElevationData(params: SRTMParams): Promise<SRTMResponse | null> {
    const point = await terrainContext(params.lat, params.lon);
    return point
      ? {
          elevation: point.elevation,
          slope: point.slope,
          aspect: point.aspect ?? 0,
          location: { lat: params.lat, lon: params.lon },
          floodRisk: this.calculateFloodRisk(point.elevation, point.slope),
        }
      : null;
  }

  private calculateFloodRisk(elevation: number, slope: number): SRTMResponse['floodRisk'] {
    const factors: string[] = [];
    let score = 0;

    if (elevation < 1000) {
      score += 0.4;
      factors.push('Low elevation');
    } else if (elevation < 1500) {
      score += 0.2;
      factors.push('Moderate elevation');
    }

    if (slope < 5) {
      score += 0.3;
      factors.push('Low slope - poor drainage');
    } else if (slope < 15) {
      score += 0.1;
      factors.push('Moderate slope');
    }

    score += 0.1;
    factors.push('Terrain analysis');

    const level = score > 0.6 ? 'high' : score > 0.3 ? 'medium' : 'low';

    return {
      level,
      score: Math.min(1, score),
      factors
    };
  }

  async getFloodRiskAssessment(lat: number, lon: number, radius: number = 1000) {
    return this.getElevationData({ lat, lon, radius });
  }

  async getTerrainProfile(bbox: [number, number, number, number]) {
    try {
      const points = this.generateGridPoints(bbox, 10);
      const elevationData = await Promise.all(
        points.map(point => this.getElevationData(point))
      );

      return elevationData.filter(data => data !== null);
    } catch (error) {
      console.error('Terrain Profile Error:', error);
      return [];
    }
  }

  private generateGridPoints(bbox: [number, number, number, number], gridSize: number) {
    const [minLon, minLat, maxLon, maxLat] = bbox;
    const points: SRTMParams[] = [];

    for (let i = 0; i < gridSize; i++) {
      for (let j = 0; j < gridSize; j++) {
        const lat = minLat + (maxLat - minLat) * (i / (gridSize - 1));
        const lon = minLon + (maxLon - minLon) * (j / (gridSize - 1));
        points.push({ lat, lon });
      }
    }

    return points;
  }
}

export const srtmAPI = new SRTMAPI();
