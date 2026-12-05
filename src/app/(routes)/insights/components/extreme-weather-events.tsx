'use client';

import { useState, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AlertCircle, AlertTriangle, Thermometer, Droplets, Wind, CloudRain, TrendingUp, Calendar } from 'lucide-react';
import { useClickedCoordinates } from '@/lib/store/map-store';
import { useExtremeWeatherEventsForTimeRange } from '@/hooks/use-extreme-weather-events';
import { Skeleton } from '@/components/ui/skeleton';

// Default coordinates: Nyarugenge (Kigali) if no point selected
const DEFAULT_COORDS = { lat: -1.9712, lon: 30.0322 };

const timeRangeOptions = [
  { value: '30d', label: 'Last 30 Days' },
  { value: '90d', label: 'Last 3 Months' },
  { value: '1y', label: 'Last Year' },
  { value: '2y', label: 'Last 2 Years' },
];

const getEventIcon = (type: string) => {
  switch (type) {
    case 'heat_wave': return <Thermometer className="h-4 w-4" />;
    case 'drought': return <Droplets className="h-4 w-4" />;
    case 'flood': return <CloudRain className="h-4 w-4" />;
    case 'storm': return <Wind className="h-4 w-4" />;
    default: return <AlertTriangle className="h-4 w-4" />;
  }
};

const getSeverityColor = (severity: string) => {
  switch (severity) {
    case 'extreme': return 'destructive';
    case 'high': return 'destructive';
    case 'moderate': return 'default';
    case 'low': return 'secondary';
    default: return 'outline';
  }
};

interface ExtremeWeatherEventsProps {
  lat?: number;
  lon?: number;
  locationName?: string;
}

export function ExtremeWeatherEvents({ lat, lon, locationName }: ExtremeWeatherEventsProps) {
  const [selectedTimeRange, setSelectedTimeRange] = useState<'30d' | '90d' | '1y' | '2y'>('1y');
  const [selectedEventType, setSelectedEventType] = useState('all');
  const clickedCoordinates = useClickedCoordinates();

  const coordinates =
    lat !== undefined && lon !== undefined
      ? { lat, lon }
      : clickedCoordinates || DEFAULT_COORDS;

  const { data: eventsData, isLoading, error } = useExtremeWeatherEventsForTimeRange(
    coordinates.lat,
    coordinates.lon,
    selectedTimeRange
  );

  const filteredEvents = useMemo(() => {
    if (!eventsData || !eventsData.events) return [];
    let events = eventsData.events;
    if (selectedEventType !== 'all') {
      events = events.filter((event) => event.type === selectedEventType);
    }
    return events;
  }, [eventsData, selectedEventType]);

  const summary = useMemo(() => {
    if (!eventsData || !eventsData.summary) {
      return {
        totalEvents: 0,
        eventsByType: {} as Record<string, number>,
        eventsBySeverity: {} as Record<string, number>,
        averageDuration: 0,
        totalImpact: 0,
      };
    }
    return eventsData.summary;
  }, [eventsData]);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Historical Weather Threshold Exceedances</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-32 w-full" />
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (error || eventsData?.metadata.status === 'unavailable') {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Historical Weather Threshold Exceedances</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-6 space-y-2">
            <AlertTriangle className="h-10 w-10 mx-auto text-amber-500" />
            <h3 className="text-base font-semibold">Archive data unavailable</h3>
            <p className="text-sm text-muted-foreground">
              {error instanceof Error
                ? error.message
                : eventsData?.metadata.limitations || 'Open-Meteo Historical Weather Archive could not be reached.'}
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <CardTitle className="text-base">
              Historical Weather Threshold Exceedances (Open-Meteo Archive)
            </CardTitle>
            <Badge variant="outline" className="text-[10px]">
              Historical Environmental Observations
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid md:grid-cols-3 gap-4">
            <div>
              <label className="text-sm font-medium mb-2 block">Time Range</label>
              <Select
                value={selectedTimeRange}
                onValueChange={(value) => {
                  if (value === '30d' || value === '90d' || value === '1y' || value === '2y') {
                    setSelectedTimeRange(value);
                  }
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select time range" />
                </SelectTrigger>
                <SelectContent>
                  {timeRangeOptions.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-sm font-medium mb-2 block">Event Type</label>
              <Select value={selectedEventType} onValueChange={setSelectedEventType}>
                <SelectTrigger>
                  <SelectValue placeholder="Select event type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Exceedances</SelectItem>
                  <SelectItem value="heat_wave">Warm Spells (≥30°C)</SelectItem>
                  <SelectItem value="drought">Dry 30-Day Windows (&lt;30 mm)</SelectItem>
                  <SelectItem value="flood">Heavy Rain Days (≥50 mm/day)</SelectItem>
                  <SelectItem value="precipitation">Moderate-Heavy Rain (25–50 mm/day)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-sm font-medium mb-2 block">Location</label>
              <div className="p-3 bg-muted rounded-md text-sm">
                <div className="font-medium">
                  {locationName || (clickedCoordinates ? 'Selected Location' : 'Nyarugenge (Default)')}
                </div>
                <div className="text-muted-foreground font-mono text-xs">
                  {coordinates.lat.toFixed(4)}°, {coordinates.lon.toFixed(4)}°
                </div>
              </div>
            </div>
          </div>
          {eventsData?.metadata.limitations && (
            <p className="text-xs text-muted-foreground">
              <strong>Source:</strong> {eventsData.metadata.dataSource}. {eventsData.metadata.limitations}
            </p>
          )}
        </CardContent>
      </Card>

      <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Threshold Exceedances</CardTitle>
            <AlertTriangle className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{summary.totalEvents}</div>
            <p className="text-xs text-muted-foreground">in {selectedTimeRange}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Average Duration</CardTitle>
            <Calendar className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{summary.averageDuration.toFixed(1)}</div>
            <p className="text-xs text-muted-foreground">days per period</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Mean Relative Intensity</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {summary.totalEvents > 0 ? `${(summary.totalImpact * 100).toFixed(0)}%` : 'N/A'}
            </div>
            <p className="text-xs text-muted-foreground">scaled to threshold</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Current Exceedances</CardTitle>
            <AlertCircle className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{eventsData?.alerts?.length || 0}</div>
            <p className="text-xs text-muted-foreground">indicative only</p>
          </CardContent>
        </Card>
      </div>

      {filteredEvents.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Detected Threshold Exceedances</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {filteredEvents.map((event) => (
                <div key={event.id} className="p-4 rounded-lg border">
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-center space-x-2">
                      {getEventIcon(event.type)}
                      <h4 className="font-medium capitalize">{event.type.replace('_', ' ')}</h4>
                      <Badge
                        variant={
                          getSeverityColor(event.severity) as
                            | 'default'
                            | 'destructive'
                            | 'secondary'
                            | 'outline'
                        }
                      >
                        {event.severity}
                      </Badge>
                    </div>
                    <div className="text-sm text-muted-foreground">
                      {event.startDate} to {event.endDate}
                    </div>
                  </div>

                  <p className="text-sm text-muted-foreground mb-3">{event.description}</p>

                  <div className="grid md:grid-cols-2 gap-4">
                    <div>
                      <p className="text-xs text-muted-foreground">Duration</p>
                      <p className="font-medium">{event.duration} day(s)</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Threshold Scaling</p>
                      <div className="flex items-center space-x-2">
                        <Progress value={(event.intensity || 0) * 100} className="h-2 flex-1" />
                        <span className="text-sm">{((event.intensity || 0) * 100).toFixed(0)}%</span>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="pt-6">
            <div className="text-center py-6">
              <AlertTriangle className="h-10 w-10 mx-auto mb-3 text-muted-foreground" />
              <h3 className="text-base font-semibold mb-1">No Threshold Exceedances Found</h3>
              <p className="text-sm text-muted-foreground">
                No archive records exceeded the configured meteorological thresholds for this period.
              </p>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
