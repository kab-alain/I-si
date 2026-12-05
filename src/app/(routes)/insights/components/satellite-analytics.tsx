'use client';

import { useClickedCoordinates } from '@/lib/store/map-store';
import { useLocationAnalytics } from '@/hooks/use-location-analytics';
import { SpectralIndicators } from '@/components/current-assessment-card';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

// Default to Nyarugenge (Kigali City) when no location is provided
const DEFAULT_COORDS = { lat: -1.9712, lon: 30.0322 };

interface SatelliteAnalyticsProps {
  lat?: number;
  lon?: number;
  locationName?: string;
}

export function SatelliteAnalytics({ lat, lon, locationName }: SatelliteAnalyticsProps) {
  const clicked = useClickedCoordinates();
  const point =
    lat !== undefined && lon !== undefined
      ? { lat, lon }
      : clicked ?? DEFAULT_COORDS;
  const { data, isLoading, error } = useLocationAnalytics(point.lat, point.lon);

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <CardTitle className="text-base">Satellite optical indicators (Sentinel-2 L2A)</CardTitle>
          <Badge variant="outline" className="text-[10px]">
            Current Environmental Conditions
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <p className="text-xs text-muted-foreground">
          {data
            ? `${data.district.name} District · `
            : locationName
              ? `${locationName} · `
              : clicked
                ? 'Selected point · '
                : 'Nyarugenge (Kigali) default · '}
          {point.lat.toFixed(4)}°, {point.lon.toFixed(4)}° (WGS84)
        </p>
        {data ? (
          <SpectralIndicators data={data} />
        ) : (
          <p className="text-muted-foreground">
            {isLoading
              ? 'Checking Sentinel Hub Statistical API coverage…'
              : error?.message || 'Unavailable'}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
