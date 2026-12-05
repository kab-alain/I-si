import { districtContext } from '@/lib/server/district-context';
import { providerAccess } from '@/lib/server/provider-request';
import { NextRequest, NextResponse } from 'next/server';
import { getAgricultureRecommendations } from '@/lib/api/agriculture';

/**
 * GET /api/agriculture/recommendation?lat=-1.9536&lon=30.0606&elevation=1500&ndvi=0.55
 *
 * Returns agro-ecological crop recommendations, modelled 16-day agro-weather metrics
 * (Open-Meteo FAO ET0 & 0-1 cm surface soil moisture) and preparation guidance.
 * Requires authenticated session, Rwanda coordinates, measured elevation and Sentinel-2 NDVI.
 */
export async function GET(request: NextRequest) {
  try {
    const denial = await providerAccess(request, 'agriculture', 30);
    if (denial) return denial;

    const { searchParams } = new URL(request.url);
    const latParam = searchParams.get('lat');
    const lonParam = searchParams.get('lon');
    const elevParam = searchParams.get('elevation');
    const ndviParam = searchParams.get('ndvi');

    const lat = latParam && latParam.trim() ? Number(latParam) : NaN;
    const lon = lonParam && lonParam.trim() ? Number(lonParam) : NaN;
    const elevation = elevParam && elevParam.trim() ? Number(elevParam) : NaN;
    const ndvi = ndviParam && ndviParam.trim() ? Number(ndviParam) : NaN;

    if (
      ![lat, lon, elevation, ndvi].every(Number.isFinite) ||
      !districtContext(lat, lon) ||
      Math.abs(ndvi) > 1 ||
      elevation < 0 ||
      elevation > 5000
    ) {
      return NextResponse.json(
        { error: 'Supply Rwanda coordinates, elevation in metres and a measured NDVI.' },
        { status: 400 }
      );
    }

    const result = await getAgricultureRecommendations({
      latitude: lat,
      longitude: lon,
      elevation,
      ndvi,
    });

    return NextResponse.json(result, {
      status: 200,
      headers: {
        'Cache-Control': 'private, no-store',
      },
    });
  } catch {
    return NextResponse.json(
      {
        success: false,
        error: 'Agricultural inputs unavailable',
      },
      { status: 503 }
    );
  }
}
