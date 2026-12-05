/**
 * Location Resolver
 *
 * Resolves Rwanda ADM2 districts (all 30 districts with verified interior coordinates
 * from `data/rwanda-districts.json`), cities/aliases, provinces, and regions.
 */

import type { Coordinates, LocationResolutionResult, GeographyData } from './types';
import geographyData from './knowledge-base/rwanda-geography.json';
import {
  RWANDA_DISTRICTS,
  findDistrictOption,
  getDistrictByName,
} from '@/lib/data/rwanda-districts';

const geography = geographyData as GeographyData;

/**
 * Main location resolution function.
 * Prioritizes verified ADM2 district polygons (all 30 Rwanda districts + major town aliases).
 */
export function resolveLocation(query: string): LocationResolutionResult {
  const normalizedQuery = query.toLowerCase().trim();

  // 1. Check exact or alias match across all 30 verified Rwanda ADM2 districts
  const districtMatch = findDistrictOption(normalizedQuery);
  if (districtMatch) {
    return {
      found: true,
      location: { lat: districtMatch.lat, lon: districtMatch.lon },
      name: `${districtMatch.name} District`,
      province: districtMatch.province,
      type: 'district',
      confidence: 'high',
      suggestion: `Using verified ADM2 interior coordinates for ${districtMatch.name} District (${districtMatch.province})`,
    };
  }

  // 2. Check legacy city list in knowledge base
  const cityMatch = findCity(normalizedQuery);
  if (cityMatch) {
    return {
      found: true,
      location: { lat: cityMatch.lat, lon: cityMatch.lon },
      name: cityMatch.name,
      province: cityMatch.province,
      type: 'city',
      confidence: 'high',
      suggestion: `Using ${cityMatch.name} coordinates for analysis`,
    };
  }

  // 3. Check province match
  const provinceMatch = findProvince(normalizedQuery);
  if (provinceMatch) {
    return {
      found: true,
      location: provinceMatch.coordinates,
      name: provinceMatch.name,
      province: provinceMatch.name,
      type: 'province',
      confidence: 'high',
      suggestion: `Using ${provinceMatch.name} representative coordinates`,
    };
  }

  // 4. Check region match (northern, southern, eastern, western, central)
  const regionMatch = findRegion(normalizedQuery);
  if (regionMatch) {
    return {
      found: true,
      location: regionMatch.center,
      name: regionMatch.name,
      type: 'region',
      confidence: 'medium',
      suggestion: `Using ${regionMatch.name} region center`,
    };
  }

  // 5. General Rwanda fallback (Kamonyi / geographic center)
  if (normalizedQuery.includes('rwanda') || normalizedQuery.length < 3) {
    return {
      found: true,
      location: geography.defaultCenter,
      name: 'Rwanda Geographic Center (Kamonyi)',
      type: 'default',
      confidence: 'low',
      suggestion: 'Using Rwanda geographic center coordinates (Kamonyi District) for general query',
    };
  }

  return {
    found: false,
    confidence: 'low',
    alternatives: RWANDA_DISTRICTS.slice(0, 6).map((d) => d.name),
    suggestion: `Location "${query}" not recognized as a Rwanda district, city, or province. Try e.g. Nyarugenge (Kigali), Huye, Rubavu, Musanze, or Nyagatare.`,
  };
}

function findCity(query: string): typeof geography.cities[0] | null {
  return (
    geography.cities.find((city) => {
      if (city.name.toLowerCase() === query) return true;
      if (city.name.toLowerCase().includes(query)) return true;
      if (city.aliases) {
        return city.aliases.some(
          (alias) => alias.toLowerCase() === query || alias.toLowerCase().includes(query)
        );
      }
      return false;
    }) || null
  );
}

function findProvince(query: string): typeof geography.provinces[0] | null {
  return (
    geography.provinces.find((province) => {
      const name = province.name.toLowerCase();
      return (
        name === query ||
        name.includes(query) ||
        query.includes(name.replace(' province', ''))
      );
    }) || null
  );
}

function findRegion(query: string): typeof geography.regions.northern | null {
  const regions = geography.regions;
  if (query.includes('north')) return regions.northern;
  if (query.includes('south')) return regions.southern;
  if (query.includes('east')) return regions.eastern;
  if (query.includes('west')) return regions.western;
  if (query.includes('central') || query.includes('center') || query.includes('middle'))
    return regions.central;
  return null;
}

export function resolveLocationWithFallback(query: string): Coordinates {
  const result = resolveLocation(query);
  if (result.found && result.location) {
    return result.location;
  }
  return geography.defaultCenter;
}

export function findNearestCity(coords: Coordinates): string {
  let nearest = RWANDA_DISTRICTS[0];
  let minDistance = calculateDistance(coords, nearest);

  for (const district of RWANDA_DISTRICTS.slice(1)) {
    const distance = calculateDistance(coords, district);
    if (distance < minDistance) {
      minDistance = distance;
      nearest = district;
    }
  }

  return `${nearest.name} District`;
}

function calculateDistance(coord1: Coordinates, coord2: Coordinates): number {
  const latDiff = coord1.lat - coord2.lat;
  const lonDiff = coord1.lon - coord2.lon;
  return Math.sqrt(latDiff * latDiff + lonDiff * lonDiff);
}

export function getRegionForCoordinates(coords: Coordinates): string {
  const { lat, lon } = coords;
  const regions = geography.regions;

  for (const [, region] of Object.entries(regions)) {
    const { bounds } = region;
    if (
      lat >= bounds.south &&
      lat <= bounds.north &&
      lon >= bounds.west &&
      lon <= bounds.east
    ) {
      return region.name;
    }
  }

  return 'Central Rwanda';
}

export function getProvinceForCoordinates(coords: Coordinates): string {
  const nearestLabel = findNearestCity(coords).replace(/\s+District$/, '');
  const district = getDistrictByName(nearestLabel);
  if (district) return district.province;

  let nearest = geography.provinces[0];
  let minDistance = calculateDistance(coords, nearest.coordinates);
  for (const province of geography.provinces.slice(1)) {
    const distance = calculateDistance(coords, province.coordinates);
    if (distance < minDistance) {
      minDistance = distance;
      nearest = province;
    }
  }
  return nearest.name;
}

export function extractCoordinatesFromQuery(query: string): Coordinates | null {
  const coordPattern = /(-?\d+\.?\d*)\s*,?\s*(-?\d+\.?\d*)/;
  const match = query.match(coordPattern);

  if (match) {
    const lat = parseFloat(match[1]);
    const lon = parseFloat(match[2]);
    if (
      lat >= geography.bounds.south &&
      lat <= geography.bounds.north &&
      lon >= geography.bounds.west &&
      lon <= geography.bounds.east
    ) {
      return { lat, lon };
    }
  }

  return null;
}

export function isWithinRwanda(coords: Coordinates): boolean {
  const { lat, lon } = coords;
  const { bounds } = geography;
  return (
    lat >= bounds.south &&
    lat <= bounds.north &&
    lon >= bounds.west &&
    lon <= bounds.east
  );
}

export function getLocationDescription(coords: Coordinates): string {
  const district = findNearestCity(coords);
  const province = getProvinceForCoordinates(coords);
  return `${district}, ${province}`;
}

export function getAllLocations() {
  return {
    districts: RWANDA_DISTRICTS,
    cities: geography.cities,
    provinces: geography.provinces,
    regions: Object.values(geography.regions),
    defaultCenter: geography.defaultCenter,
  };
}

export function searchLocations(
  searchTerm: string
): Array<{ name: string; type: string; coordinates: Coordinates }> {
  const normalizedSearch = searchTerm.toLowerCase();
  const results: Array<{ name: string; type: string; coordinates: Coordinates }> = [];

  RWANDA_DISTRICTS.forEach((district) => {
    if (
      district.name.toLowerCase().includes(normalizedSearch) ||
      district.aliases?.some((a) => a.toLowerCase().includes(normalizedSearch))
    ) {
      results.push({
        name: `${district.name} District`,
        type: 'district',
        coordinates: { lat: district.lat, lon: district.lon },
      });
    }
  });

  geography.provinces.forEach((province) => {
    if (province.name.toLowerCase().includes(normalizedSearch)) {
      results.push({
        name: province.name,
        type: 'province',
        coordinates: province.coordinates,
      });
    }
  });

  return results;
}
