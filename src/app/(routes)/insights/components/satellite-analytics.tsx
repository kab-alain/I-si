'use client';

import { useClickedCoordinates } from '@/lib/store/map-store';
import { useLocationAnalytics } from '@/hooks/use-location-analytics';
import { SpectralIndicators } from '@/components/current-assessment-card';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

// Default to Kigali (Nyarugenge) when no map point has been clicked
const DEFAULT_COORDS = { lat: -1.9536, lon: 30.0606 };

export function SatelliteAnalytics() {
  const clicked = useClickedCoordinates();
  const point = clicked ?? DEFAULT_COORDS;
  const { data, isLoading, error } = useLocationAnalytics(point.lat, point.lon);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Satellite optical indicators (Sentinel-2 L2A)</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <p className="text-xs text-muted-foreground">
          {data ? `${data.district.name} District · ` : clicked ? 'Selected point · ' : 'Kigali default · '}
          {point.lat.toFixed(4)}°, {point.lon.toFixed(4)}° (WGS84)
        </p>
        {data ? (
          <SpectralIndicators data={data} />
        ) : (
          <p className="text-muted-foreground">
            {isLoading ? 'Checking Sentinel Hub Statistical API coverage…' : error?.message || 'Unavailable'}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
