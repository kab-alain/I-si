import { booleanPointInPolygon } from '@turf/boolean-point-in-polygon';
import type { FeatureCollection, Polygon, MultiPolygon } from 'geojson';
import boundaries from '../../../data/rwanda-districts.json';

type DistrictProperties = {
  shapeName: string;
  shapeISO?: string;
  shapeID?: string;
  rema2018: {
    exposure: number;
    vulnerability: number;
  };
};

type DistrictCollection = FeatureCollection<Polygon | MultiPolygon, DistrictProperties> & {
  attribution?: string;
};

const districts = boundaries as unknown as DistrictCollection;
const BOUNDARY_ATTRIBUTION =
  districts.attribution ??
  'Open Data Rwanda via geoBoundaries gbOpen RWA ADM2, 2012, CC BY 4.0. Simplified polygons. Added district-level REMA 2018 Table 3.12 exposure and vulnerability indices.';

export interface DistrictContext {
  name: string;
  exposure: number;
  vulnerability: number;
  year: 2018;
  contextType: 'historical_district_baseline';
  source: string;
  boundaryAttribution: string;
  note: string;
}

export function districtContext(lat: number, lon: number): DistrictContext | null {
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    lat < -2.9 ||
    lat > -1 ||
    lon < 28.7 ||
    lon > 31
  ) {
    return null;
  }
  const area = districts.features.find(feature => booleanPointInPolygon([lon, lat], feature));
  if (!area) return null;

  return {
    name: area.properties.shapeName,
    exposure: area.properties.rema2018.exposure,
    vulnerability: area.properties.rema2018.vulnerability,
    year: 2018,
    contextType: 'historical_district_baseline',
    source: 'REMA (2018), Assessment of Climate Change Vulnerability in Rwanda, Table 3.12',
    boundaryAttribution: BOUNDARY_ATTRIBUTION,
    note: 'Historical district-level household survey context (2018). Separate from current physical hazard and site-specific exposure.',
  };
}
