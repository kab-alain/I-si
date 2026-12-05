/**
 * Rwanda ADM2 District Catalog (30 districts across 5 provinces).
 *
 * Representative coordinates are verified interior points (`pointOnFeature`) inside
 * the corresponding geoBoundaries gbOpen RWA ADM2 (2012, Open Data Rwanda, CC BY 4.0)
 * polygons in `data/rwanda-districts.json`.
 *
 * REMA 2018 exposure and vulnerability values come from:
 * REMA (2018), Assessment of Climate Change Vulnerability in Rwanda, Table 3.12.
 * They represent historical district-level baseline context (0–1 scale) and are
 * strictly separate from current physical hazard and future predictions.
 */

export type RwandaProvince =
  | 'Kigali City'
  | 'Northern Province'
  | 'Southern Province'
  | 'Eastern Province'
  | 'Western Province';

export interface RwandaDistrictOption {
  name: string;
  province: RwandaProvince;
  /** Verified interior latitude inside the ADM2 polygon (WGS84) */
  lat: number;
  /** Verified interior longitude inside the ADM2 polygon (WGS84) */
  lon: number;
  /** Polygon bounding box [west, south, east, north] */
  bbox: [number, number, number, number];
  rema2018: {
    exposure: number;
    vulnerability: number;
  };
  aliases?: string[];
}

export const RWANDA_PROVINCES: readonly RwandaProvince[] = [
  'Kigali City',
  'Northern Province',
  'Southern Province',
  'Eastern Province',
  'Western Province',
] as const;

export const REMA_2018_SOURCE =
  'REMA (2018), Assessment of Climate Change Vulnerability in Rwanda, Table 3.12';

export const ADM2_BOUNDARY_ATTRIBUTION =
  'Open Data Rwanda via geoBoundaries gbOpen RWA ADM2 (2012 representation), CC BY 4.0. Simplified polygons.';

export const DEFAULT_DISTRICT_NAME = 'Nyarugenge';

export const RWANDA_DISTRICTS: readonly RwandaDistrictOption[] = [
  // Kigali City (3)
  {
    name: 'Nyarugenge',
    province: 'Kigali City',
    lat: -1.9712,
    lon: 30.0322,
    bbox: [29.9775, -2.0757, 30.0868, -1.8668],
    rema2018: { exposure: 0.312, vulnerability: 0.475 },
    aliases: ['Kigali', 'Kigali City', 'Capital'],
  },
  {
    name: 'Gasabo',
    province: 'Kigali City',
    lat: -1.8837,
    lon: 30.1333,
    bbox: [29.9894, -1.9876, 30.2772, -1.7797],
    rema2018: { exposure: 0.319, vulnerability: 0.444 },
  },
  {
    name: 'Kicukiro',
    province: 'Kigali City',
    lat: -2.0163,
    lon: 30.1426,
    bbox: [30.0485, -2.0797, 30.2368, -1.9528],
    rema2018: { exposure: 0.326, vulnerability: 0.478 },
  },

  // Northern Province (5)
  {
    name: 'Burera',
    province: 'Northern Province',
    lat: -1.4609,
    lon: 29.8269,
    bbox: [29.6562, -1.6129, 29.9976, -1.3089],
    rema2018: { exposure: 0.403, vulnerability: 0.471 },
  },
  {
    name: 'Gakenke',
    province: 'Northern Province',
    lat: -1.7115,
    lon: 29.7826,
    bbox: [29.6325, -1.8733, 29.9327, -1.5497],
    rema2018: { exposure: 0.39, vulnerability: 0.452 },
  },
  {
    name: 'Gicumbi',
    province: 'Northern Province',
    lat: -1.6188,
    lon: 30.1098,
    bbox: [29.944, -1.8458, 30.2756, -1.3919],
    rema2018: { exposure: 0.424, vulnerability: 0.472 },
    aliases: ['Byumba'],
  },
  {
    name: 'Musanze',
    province: 'Northern Province',
    lat: -1.4923,
    lon: 29.6076,
    bbox: [29.45, -1.5988, 29.7652, -1.3858],
    rema2018: { exposure: 0.378, vulnerability: 0.454 },
    aliases: ['Ruhengeri'],
  },
  {
    name: 'Rulindo',
    province: 'Northern Province',
    lat: -1.7515,
    lon: 29.9986,
    bbox: [29.8643, -1.9134, 30.133, -1.5896],
    rema2018: { exposure: 0.35, vulnerability: 0.451 },
  },

  // Southern Province (8)
  {
    name: 'Gisagara',
    province: 'Southern Province',
    lat: -2.6085,
    lon: 29.8344,
    bbox: [29.6979, -2.8201, 29.9708, -2.3969],
    rema2018: { exposure: 0.43, vulnerability: 0.537 },
  },
  {
    name: 'Huye',
    province: 'Southern Province',
    lat: -2.5321,
    lon: 29.7147,
    bbox: [29.5834, -2.6957, 29.846, -2.3686],
    rema2018: { exposure: 0.394, vulnerability: 0.566 },
    aliases: ['Butare', 'Butare City'],
  },
  {
    name: 'Kamonyi',
    province: 'Southern Province',
    lat: -2.0277,
    lon: 29.9024,
    bbox: [29.7841, -2.2025, 30.0208, -1.8529],
    rema2018: { exposure: 0.413, vulnerability: 0.502 },
  },
  {
    name: 'Muhanga',
    province: 'Southern Province',
    lat: -1.9386,
    lon: 29.7149,
    bbox: [29.6124, -2.146, 29.8175, -1.7312],
    rema2018: { exposure: 0.388, vulnerability: 0.472 },
    aliases: ['Gitarama'],
  },
  {
    name: 'Nyamagabe',
    province: 'Southern Province',
    lat: -2.4001,
    lon: 29.4653,
    bbox: [29.2647, -2.6003, 29.666, -2.1998],
    rema2018: { exposure: 0.38, vulnerability: 0.52 },
    aliases: ['Gikongoro'],
  },
  {
    name: 'Nyanza',
    province: 'Southern Province',
    lat: -2.3437,
    lon: 29.7832,
    bbox: [29.5817, -2.4558, 29.9847, -2.2317],
    rema2018: { exposure: 0.425, vulnerability: 0.525 },
  },
  {
    name: 'Nyaruguru',
    province: 'Southern Province',
    lat: -2.6863,
    lon: 29.5375,
    bbox: [29.3281, -2.8401, 29.7469, -2.5325],
    rema2018: { exposure: 0.388, vulnerability: 0.527 },
  },
  {
    name: 'Ruhango',
    province: 'Southern Province',
    lat: -2.1935,
    lon: 29.7763,
    bbox: [29.5619, -2.2865, 29.9907, -2.1005],
    rema2018: { exposure: 0.412, vulnerability: 0.536 },
  },

  // Eastern Province (7)
  {
    name: 'Bugesera',
    province: 'Eastern Province',
    lat: -2.2331,
    lon: 30.167,
    bbox: [29.9596, -2.4381, 30.3744, -2.0282],
    rema2018: { exposure: 0.395, vulnerability: 0.494 },
    aliases: ['Nyamata'],
  },
  {
    name: 'Gatsibo',
    province: 'Eastern Province',
    lat: -1.619,
    lon: 30.4454,
    bbox: [30.1625, -1.876, 30.8392, -1.4582],
    rema2018: { exposure: 0.311, vulnerability: 0.459 },
  },
  {
    name: 'Kayonza',
    province: 'Eastern Province',
    lat: -1.8624,
    lon: 30.6295,
    bbox: [30.4198, -2.125, 30.8392, -1.5997],
    rema2018: { exposure: 0.392, vulnerability: 0.5 },
  },
  {
    name: 'Kirehe',
    province: 'Eastern Province',
    lat: -2.1959,
    lon: 30.6788,
    bbox: [30.4578, -2.4203, 30.8997, -1.9715],
    rema2018: { exposure: 0.397, vulnerability: 0.487 },
  },
  {
    name: 'Ngoma',
    province: 'Eastern Province',
    lat: -2.1977,
    lon: 30.4603,
    bbox: [30.2596, -2.3499, 30.661, -2.0455],
    rema2018: { exposure: 0.411, vulnerability: 0.498 },
    aliases: ['Kibungo'],
  },
  {
    name: 'Nyagatare',
    province: 'Eastern Province',
    lat: -1.2976,
    lon: 30.4057,
    bbox: [30.0704, -1.5479, 30.7411, -1.0472],
    rema2018: { exposure: 0.336, vulnerability: 0.513 },
  },
  {
    name: 'Rwamagana',
    province: 'Eastern Province',
    lat: -1.9787,
    lon: 30.3547,
    bbox: [30.2206, -2.1333, 30.4889, -1.8241],
    rema2018: { exposure: 0.336, vulnerability: 0.484 },
  },

  // Western Province (7)
  {
    name: 'Karongi',
    province: 'Western Province',
    lat: -2.1741,
    lon: 29.3921,
    bbox: [29.1596, -2.3244, 29.6245, -2.0238],
    rema2018: { exposure: 0.449, vulnerability: 0.543 },
    aliases: ['Kibuye'],
  },
  {
    name: 'Ngororero',
    province: 'Western Province',
    lat: -1.904,
    lon: 29.5367,
    bbox: [29.3982, -2.0859, 29.6752, -1.7221],
    rema2018: { exposure: 0.452, vulnerability: 0.503 },
  },
  {
    name: 'Nyabihu',
    province: 'Western Province',
    lat: -1.6415,
    lon: 29.5104,
    bbox: [29.3808, -1.777, 29.64, -1.506],
    rema2018: { exposure: 0.432, vulnerability: 0.502 },
  },
  {
    name: 'Nyamasheke',
    province: 'Western Province',
    lat: -2.3577,
    lon: 29.1527,
    bbox: [28.9614, -2.569, 29.344, -2.1465],
    rema2018: { exposure: 0.45, vulnerability: 0.514 },
  },
  {
    name: 'Rubavu',
    province: 'Western Province',
    lat: -1.6407,
    lon: 29.3138,
    bbox: [29.1905, -1.7735, 29.4372, -1.5079],
    rema2018: { exposure: 0.351, vulnerability: 0.5 },
    aliases: ['Gisenyi'],
  },
  {
    name: 'Rusizi',
    province: 'Western Province',
    lat: -2.558,
    lon: 29.1149,
    bbox: [28.8618, -2.7447, 29.3679, -2.3713],
    rema2018: { exposure: 0.426, vulnerability: 0.487 },
    aliases: ['Cyangugu'],
  },
  {
    name: 'Rutsiro',
    province: 'Western Province',
    lat: -1.8998,
    lon: 29.346,
    bbox: [29.1264, -2.0702, 29.5656, -1.7294],
    rema2018: { exposure: 0.404, vulnerability: 0.498 },
  },
] as const;

const DISTRICT_BY_NAME = new Map<string, RwandaDistrictOption>(
  RWANDA_DISTRICTS.map((d) => [d.name.toLowerCase(), d])
);

export function getDistrictByName(name: string): RwandaDistrictOption | null {
  return DISTRICT_BY_NAME.get(name.trim().toLowerCase()) ?? null;
}

export function getProvinceForDistrict(districtName: string): RwandaProvince | null {
  return getDistrictByName(districtName)?.province ?? null;
}

export function getDistrictsByProvince(
  province: RwandaProvince | 'All'
): RwandaDistrictOption[] {
  const list =
    province === 'All'
      ? [...RWANDA_DISTRICTS]
      : RWANDA_DISTRICTS.filter((d) => d.province === province);
  return list.sort((a, b) => a.name.localeCompare(b.name));
}

export function findDistrictOption(query: string): RwandaDistrictOption | null {
  const q = query.trim().toLowerCase().replace(/\s+district$/, '');
  if (!q) return null;

  const exact = DISTRICT_BY_NAME.get(q);
  if (exact) return exact;

  for (const district of RWANDA_DISTRICTS) {
    if (district.aliases?.some((alias) => alias.toLowerCase() === q)) {
      return district;
    }
  }

  for (const district of RWANDA_DISTRICTS) {
    if (
      district.name.toLowerCase().includes(q) ||
      q.includes(district.name.toLowerCase()) ||
      district.aliases?.some(
        (alias) => alias.toLowerCase().includes(q) || q.includes(alias.toLowerCase())
      )
    ) {
      return district;
    }
  }

  return null;
}

/**
 * Five provincial representative districts for multi-location comparison charts.
 */
export const FIVE_PROVINCE_BENCHMARK_DISTRICTS: readonly RwandaDistrictOption[] = [
  getDistrictByName('Nyarugenge')!,
  getDistrictByName('Huye')!,
  getDistrictByName('Rubavu')!,
  getDistrictByName('Musanze')!,
  getDistrictByName('Nyagatare')!,
];
