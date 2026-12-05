import { NextResponse } from 'next/server';
import { authorize } from '@/lib/auth/session';
import boundaries from '../../../../../data/rwanda-districts.json';
import {
  ADM2_BOUNDARY_ATTRIBUTION,
  REMA_2018_SOURCE,
  getProvinceForDistrict,
} from '@/lib/data/rwanda-districts';

export const runtime = 'nodejs';

type RawFeature = {
  type: 'Feature';
  properties: {
    shapeName: string;
    shapeISO?: string;
    shapeID?: string;
    shapeGroup?: string;
    shapeType?: string;
    rema2018: {
      exposure: number;
      vulnerability: number;
    };
  };
  geometry: unknown;
};

const rawCollection = boundaries as unknown as {
  type: 'FeatureCollection';
  name?: string;
  attribution?: string;
  features: RawFeature[];
};

const enrichedCollection = {
  type: 'FeatureCollection' as const,
  name: rawCollection.name ?? 'geoBoundaries-RWA-ADM2_simplified',
  metadata: {
    boundaryAttribution: rawCollection.attribution ?? ADM2_BOUNDARY_ATTRIBUTION,
    vulnerabilitySource: REMA_2018_SOURCE,
    vulnerabilityYear: 2018,
    contextType: 'historical_district_baseline',
    note: 'Historical district-level household survey baseline (REMA 2018 Table 3.12). Separate from current physical hazard and experimental future predictions.',
  },
  features: rawCollection.features.map((f) => ({
    type: 'Feature' as const,
    properties: {
      ...f.properties,
      province: getProvinceForDistrict(f.properties.shapeName) ?? 'Unknown',
      rema2018_exposure: f.properties.rema2018.exposure,
      rema2018_vulnerability: f.properties.rema2018.vulnerability,
    },
    geometry: f.geometry,
  })),
};

export async function GET(req: Request) {
  const access = await authorize(req);
  if (access.error) return access.error;

  return NextResponse.json(enrichedCollection, {
    headers: {
      'Cache-Control': 'private, max-age=3600',
    },
  });
}
