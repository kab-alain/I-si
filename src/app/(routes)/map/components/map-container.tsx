'use client';

import { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import 'mapbox-gl/dist/mapbox-gl.css';
import Map, {
  MapRef,
  Source,
  Layer,
  Marker,
  NavigationControl,
  ScaleControl,
  FullscreenControl,
  AttributionControl,
} from 'react-map-gl/mapbox';
import type { MapMouseEvent } from 'react-map-gl/mapbox';
import { useQuery } from '@tanstack/react-query';
import { RWANDA_CENTER, getRwandaZoomLevel } from '@/lib/utils/geo-utils';
import { ErrorBoundary } from '@/components/error-boundary';
import { useMapStore } from '@/lib/store/map-store';
import type { Coordinates } from '@/types';
import type { RwandaDistrictOption, RwandaProvince } from '@/lib/data/rwanda-districts';
import { X, Locate, MapPin, Download, Globe, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import toast from 'react-hot-toast';
import { sentinelHubAPI } from '@/lib/api/sentinel-hub';
import { gibsClient, GibsLayerKey, GIBS_DATASETS } from '@/lib/api/nasa-gibs';
import { useGeolocation } from '@/hooks/use-geolocation';
import { LocationAnalyticsPanel } from '@/components/location-analytics-panel';
import { ClimateRiskPopup } from '@/components/ClimateRiskPopup';
import { LayerLegend } from './layer-legend';
import { useAuthStore } from '@/lib/store/auth-store';
import { isAnalystOrAdmin } from '@/lib/auth/permissions';
import type { NationalRiskSnapshot } from '@/lib/server/national-risk-scan';

interface DistrictGeoJsonFeature {
  type: 'Feature';
  properties: {
    shapeName: string;
    province: string;
    rema2018_exposure: number;
    rema2018_vulnerability: number;
  };
  geometry: GeoJSON.Polygon | GeoJSON.MultiPolygon;
}

interface DistrictGeoJsonCollection {
  type: 'FeatureCollection';
  features: DistrictGeoJsonFeature[];
}

interface MapContainerProps {
  selectedLayers: string[];
  timeRange: string;
  mapStyle: string;
  selectedProvince?: RwandaProvince | 'All';
  selectedDistrict?: RwandaDistrictOption | null;
  resetSignal?: number;
  onDistrictDetected?: (districtName: string | null) => void;
}

interface HoveredDistrictInfo {
  name: string;
  province: string;
  exposure: number;
  vulnerability: number;
  liveFlood?: number | null;
  liveDrought?: number | null;
}

export function MapContainer({
  selectedLayers,
  timeRange,
  mapStyle,
  selectedProvince = 'All',
  selectedDistrict = null,
  resetSignal = 0,
  onDistrictDetected,
}: MapContainerProps) {
  const mapRef = useRef<MapRef>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Automatically resize Mapbox canvas when the sidebar is dragged, collapsed, or viewport changes
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let rafId: number | null = null;
    const observer = new ResizeObserver(() => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        mapRef.current?.resize();
      });
    });
    observer.observe(el);
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, []);

  const [showAnalytics, setShowAnalytics] = useState(false);
  const [showPopup, setShowPopup] = useState(true);
  const [analyticsCoordinates, setAnalyticsCoordinates] = useState<Coordinates | null>(null);
  const [hoveredDistrict, setHoveredDistrict] = useState<HoveredDistrictInfo | null>(null);
  const [mapboxToken] = useState(process.env.NEXT_PUBLIC_MAPBOX_TOKEN);

  const { coordinates: geoCoordinates, isLoading: isGeoLoading, error: geoError, getLocation } =
    useGeolocation();

  const {
    selectedLocation,
    setMapLoaded,
    handleMapClick,
    setViewport,
    setSelectedLocation,
    clearMarkers,
  } = useMapStore();

  const currentUser = useAuthStore((s) => s.user);
  const canRunNationalScan = isAnalystOrAdmin(currentUser?.role);
  const [scanningNational, setScanningNational] = useState(false);

  // Fetch Rwanda ADM2 GeoJSON boundaries + REMA 2018 district indices
  const { data: districtsGeoJson } = useQuery<DistrictGeoJsonCollection>({
    queryKey: ['rwanda-adm2-districts-geojson'],
    queryFn: async () => {
      const res = await fetch('/api/boundaries/districts');
      if (!res.ok) throw new Error('Failed to load Rwanda ADM2 district boundaries');
      return res.json();
    },
    staleTime: 1000 * 60 * 60,
    retry: 1,
  });

  // Fetch latest persisted 30-district national risk snapshot
  const { data: nationalData, refetch: refetchNational } = useQuery<{
    snapshot: NationalRiskSnapshot | null;
  }>({
    queryKey: ['national-risk-snapshot'],
    queryFn: async () => {
      const res = await fetch('/api/assessments/national', { cache: 'no-store' });
      if (!res.ok) return { snapshot: null };
      return res.json();
    },
    staleTime: 1000 * 60 * 5,
    retry: 0,
  });

  const nationalByDistrict = useMemo(() => {
    const map: Record<string, NationalRiskSnapshot['districts'][number]> = {};
    for (const row of nationalData?.snapshot?.districts ?? []) {
      map[row.district.toLowerCase()] = row;
    }
    return map;
  }, [nationalData]);

  const filteredDistrictsGeoJson = useMemo(() => {
    if (!districtsGeoJson) return null;
    const baseFeatures =
      !selectedProvince || selectedProvince === 'All'
        ? districtsGeoJson.features
        : districtsGeoJson.features.filter((f) => f.properties.province === selectedProvince);

    return {
      ...districtsGeoJson,
      features: baseFeatures.map((f) => {
        const live = nationalByDistrict[f.properties.shapeName.toLowerCase()];
        return {
          ...f,
          properties: {
            ...f.properties,
            live_flood_score: live?.currentFlood ?? -1,
            live_drought_score: live?.currentDrought ?? -1,
            live_flood_pred7d: live?.predictedFlood7d ?? -1,
            live_drought_pred30d: live?.predictedDrought30d ?? -1,
          },
        };
      }),
    };
  }, [districtsGeoJson, selectedProvince, nationalByDistrict]);

  const showBoundaries = selectedLayers.includes('rwanda-adm2-boundaries');
  const showVulnerabilityChoropleth = selectedLayers.includes('rema-2018-vulnerability');
  const showExposureChoropleth = selectedLayers.includes('rema-2018-exposure');
  const showNationalFlood = selectedLayers.includes('national-flood-risk');
  const showNationalDrought = selectedLayers.includes('national-drought-risk');
  const showAnyDistrictLayer =
    showBoundaries ||
    showVulnerabilityChoropleth ||
    showExposureChoropleth ||
    showNationalFlood ||
    showNationalDrought;

  const handleRunNationalScan = async () => {
    setScanningNational(true);
    try {
      toast('Scanning all 30 Rwanda districts…');
      const res = await fetch('/api/assessments/national', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'National scan failed');
      await refetchNational();
      toast.success(data.message);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'National scan failed');
    } finally {
      setScanningNational(false);
    }
  };

  const handleExportGeoJson = () => {
    if (!filteredDistrictsGeoJson) {
      toast.error('District boundaries not loaded yet');
      return;
    }
    const blob = new Blob([JSON.stringify(filteredDistrictsGeoJson, null, 2)], {
      type: 'application/geo+json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rwanda-adm2-climate-risk-${new Date().toISOString().slice(0, 10)}.geojson`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Exported Rwanda 30-district GeoJSON layer');
  };

  // Fly to district when selected from the Geographical Filter
  useEffect(() => {
    if (!selectedDistrict) return;
    const coords: Coordinates = { lat: selectedDistrict.lat, lon: selectedDistrict.lon };
    setAnalyticsCoordinates(coords);
    setShowPopup(true);
    setSelectedLocation({
      coordinates: coords,
      name: `${selectedDistrict.name} District`,
    });

    const map = mapRef.current?.getMap();
    if (map) {
      const [west, south, east, north] = selectedDistrict.bbox;
      map.fitBounds(
        [
          [west, south],
          [east, north],
        ],
        { padding: 64, maxZoom: 11.5, duration: 1100 }
      );
    }
  }, [selectedDistrict, setSelectedLocation]);

  // Reset Rwanda view when requested
  useEffect(() => {
    if (resetSignal === 0) return;
    mapRef.current?.flyTo({
      center: [RWANDA_CENTER.lon, RWANDA_CENTER.lat],
      zoom: getRwandaZoomLevel(),
      duration: 1000,
    });
  }, [resetSignal]);

  const handleMapLoad = useCallback(() => {
    setMapLoaded(true);
    mapRef.current?.getMap().resize();
  }, [setMapLoaded]);

  const onMapClick = useCallback(
    (event: MapMouseEvent) => {
      const { lngLat } = event;
      const coordinates: Coordinates = { lat: lngLat.lat, lon: lngLat.lng };
      const districtFeature = event.features?.find(
        (f) => f.source === 'rwanda-adm2-districts' && f.properties?.shapeName
      );
      const clickedDistrictName =
        typeof districtFeature?.properties?.shapeName === 'string'
          ? districtFeature.properties.shapeName
          : null;

      handleMapClick({
        coordinates,
        timestamp: new Date(),
        features: event.features,
      });

      if (clickedDistrictName) {
        onDistrictDetected?.(clickedDistrictName);
      }

      setAnalyticsCoordinates(coordinates);
      setShowPopup(true);

      mapRef.current?.flyTo({
        center: [lngLat.lng, lngLat.lat],
        zoom: 11.5,
        duration: 1200,
        essential: true,
      });

      toast.success(
        clickedDistrictName ? `${clickedDistrictName} District selected` : 'Location selected',
        { icon: '📍', duration: 2000 }
      );
    },
    [handleMapClick, onDistrictDetected]
  );

  const onMapHover = useCallback((event: MapMouseEvent) => {
    const feat = event.features?.find((f) => f.source === 'rwanda-adm2-districts');
    if (feat?.properties?.shapeName) {
      setHoveredDistrict({
        name: String(feat.properties.shapeName),
        province: String(feat.properties.province ?? ''),
        exposure: Number(feat.properties.rema2018_exposure ?? 0),
        vulnerability: Number(feat.properties.rema2018_vulnerability ?? 0),
      });
    } else {
      setHoveredDistrict(null);
    }
  }, []);

  const handleMove = useCallback(() => {
    if (!mapRef.current) return;
    const map = mapRef.current.getMap();
    const { lat, lng } = map.getCenter();
    setViewport({
      latitude: lat,
      longitude: lng,
      zoom: map.getZoom(),
      bearing: map.getBearing(),
      pitch: map.getPitch(),
    });
  }, [setViewport]);

  const handleClearSelection = useCallback(() => {
    setSelectedLocation(null);
    setShowAnalytics(false);
    setShowPopup(false);
    setAnalyticsCoordinates(null);
    onDistrictDetected?.(null);
    clearMarkers();
  }, [setSelectedLocation, clearMarkers, onDistrictDetected]);

  const handlePinMe = useCallback(() => {
    getLocation();
  }, [getLocation]);

  useEffect(() => {
    if (geoCoordinates && !geoError) {
      mapRef.current?.flyTo({
        center: [geoCoordinates.lon, geoCoordinates.lat],
        zoom: 12,
        duration: 1500,
      });
      setAnalyticsCoordinates(geoCoordinates);
      setShowPopup(true);
      setSelectedLocation({
        coordinates: geoCoordinates,
      });
    }
  }, [geoCoordinates, geoError, setSelectedLocation]);

  if (!mapboxToken) {
    return (
      <div className="p-10 text-center space-y-2">
        <p className="font-semibold">Mapbox Token Not Configured</p>
        <p className="text-xs text-muted-foreground">
          Set <code>NEXT_PUBLIC_MAPBOX_TOKEN</code> to render the interactive Mapbox canvas. You can
          still use the Geographical Filter and Analysis tabs in the sidebar.
        </p>
      </div>
    );
  }

  const renderGibsLayer = (layerKey: GibsLayerKey) => {
    if (!selectedLayers.includes(layerKey)) return null;

    const url = gibsClient.getTileUrl(layerKey);
    if (!url) return null;
    const maxZoom = gibsClient.getMaxZoom(layerKey);
    const isVector = gibsClient.isVector(layerKey);
    const opacity = 0.78;

    if (isVector) {
      return (
        <Source
          key={layerKey}
          id={`nasa-${layerKey}`}
          type="vector"
          tiles={[url]}
          maxzoom={maxZoom}
        >
          <Layer
            id={`nasa-${layerKey}-layer`}
            type="circle"
            source-layer={GIBS_DATASETS[layerKey].id}
            beforeId="waterway-label"
            paint={{
              'circle-color': '#ff3300',
              'circle-radius': ['interpolate', ['linear'], ['zoom'], 5, 2, 10, 4, 15, 8],
              'circle-stroke-width': 1,
              'circle-stroke-color': '#ffffff',
              'circle-opacity': opacity,
            }}
          />
        </Source>
      );
    }

    return (
      <Source
        key={layerKey}
        id={`nasa-${layerKey}`}
        type="raster"
        tiles={[url]}
        tileSize={256}
        maxzoom={maxZoom}
      >
        <Layer
          id={`nasa-${layerKey}-layer`}
          type="raster"
          beforeId="waterway-label"
          paint={{
            'raster-opacity': opacity,
            'raster-fade-duration': 300,
          }}
        />
      </Source>
    );
  };

  const renderSentinelLayer = (
    layerId: 'ndvi' | 'moisture-index' | 'ndwi' | 'false-color',
    tileUrl: string
  ) => {
    if (!selectedLayers.includes(layerId) || !tileUrl) return null;
    return (
      <Source
        key={`sentinel-${layerId}`}
        id={`sentinel-${layerId}`}
        type="raster"
        tiles={[tileUrl]}
        tileSize={256}
        maxzoom={14}
      >
        <Layer
          id={`sentinel-${layerId}-layer`}
          type="raster"
          beforeId="waterway-label"
          paint={{ 'raster-opacity': 0.72 }}
        />
      </Source>
    );
  };

  const interactiveLayerIds = showAnyDistrictLayer
    ? ['rwanda-adm2-hit-fill']
    : undefined;

  return (
    <ErrorBoundary>
      <div ref={containerRef} className="w-full h-full relative">
        {/* Map Action Controls */}
        <div className="absolute top-4 left-1/2 -translate-x-1/2 z-10 flex gap-2 flex-wrap justify-center">
          <Button
            variant="default"
            size="sm"
            onClick={handlePinMe}
            disabled={isGeoLoading}
            className="shadow-lg"
          >
            <Locate className={`h-4 w-4 mr-2 ${isGeoLoading ? 'animate-spin' : ''}`} />
            {isGeoLoading ? 'Locating...' : 'Pin Me'}
          </Button>
          {(selectedLocation || analyticsCoordinates || showAnalytics || showPopup) && (
            <Button
              variant="secondary"
              size="sm"
              onClick={handleClearSelection}
              className="shadow-lg"
            >
              <X className="h-4 w-4 mr-2" /> Clear
            </Button>
          )}
          {analyticsCoordinates && !showPopup && (
            <Button
              variant="default"
              size="sm"
              onClick={() => setShowPopup(true)}
              className="shadow-lg"
            >
              Show Climate Panel
            </Button>
          )}
          {canRunNationalScan && (showNationalFlood || showNationalDrought) && (
            <Button
              variant="default"
              size="sm"
              onClick={handleRunNationalScan}
              disabled={scanningNational}
              className="shadow-lg"
            >
              {scanningNational ? (
                <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
              ) : (
                <Globe className="h-4 w-4 mr-1.5" />
              )}
              {scanningNational ? 'Scanning 30 Districts…' : 'Scan 30 Districts'}
            </Button>
          )}
          {filteredDistrictsGeoJson && (
            <Button
              variant="secondary"
              size="sm"
              onClick={handleExportGeoJson}
              className="shadow-lg"
              title="Export 30-district GeoJSON with REMA 2018 & live national risk attributes"
            >
              <Download className="h-4 w-4 mr-1.5" />
              GeoJSON
            </Button>
          )}
        </div>

        {/* Hovered District REMA 2018 & Live National Context Tooltip */}
        {hoveredDistrict && showAnyDistrictLayer && (
          <div className="hidden sm:block absolute bottom-16 left-4 z-10 max-w-xs rounded-lg border bg-background/95 backdrop-blur px-3 py-2 shadow-lg text-xs pointer-events-none">
            <p className="font-semibold text-foreground">
              {hoveredDistrict.name} District · {hoveredDistrict.province}
            </p>
            {(nationalByDistrict[hoveredDistrict.name.toLowerCase()]?.currentFlood != null ||
              nationalByDistrict[hoveredDistrict.name.toLowerCase()]?.currentDrought != null) && (
              <p className="text-[11px] text-foreground mt-0.5">
                Live Scan: Flood{' '}
                <strong>
                  {Math.round(
                    (nationalByDistrict[hoveredDistrict.name.toLowerCase()]?.currentFlood ?? 0) *
                      100
                  )}
                  %
                </strong>{' '}
                · Drought{' '}
                <strong>
                  {Math.round(
                    (nationalByDistrict[hoveredDistrict.name.toLowerCase()]?.currentDrought ?? 0) *
                      100
                  )}
                  %
                </strong>
              </p>
            )}
            <p className="text-[11px] text-muted-foreground mt-0.5">
              REMA 2018 baseline (Table 3.12): Exposure{' '}
              <strong className="text-foreground">{hoveredDistrict.exposure.toFixed(3)}</strong> ·
              Vulnerability{' '}
              <strong className="text-foreground">
                {hoveredDistrict.vulnerability.toFixed(3)}
              </strong>
            </p>
            <p className="text-[10px] text-muted-foreground">
              Click anywhere in this district to compute current hazard screening &amp; future
              predictions.
            </p>
          </div>
        )}

        {showAnalytics && analyticsCoordinates && (
          <LocationAnalyticsPanel
            lat={analyticsCoordinates.lat}
            lon={analyticsCoordinates.lon}
            onClose={() => setShowAnalytics(false)}
          />
        )}

        {/* Floating NASA GIBS Legends */}
        <LayerLegend selectedLayers={selectedLayers} />

        <Map
          ref={mapRef}
          mapboxAccessToken={mapboxToken}
          initialViewState={{
            longitude: RWANDA_CENTER.lon,
            latitude: RWANDA_CENTER.lat,
            zoom: getRwandaZoomLevel(),
          }}
          minZoom={2}
          maxZoom={22}
          style={{ width: '100%', height: '100%' }}
          mapStyle={`mapbox://styles/mapbox/${mapStyle}`}
          onLoad={handleMapLoad}
          onClick={onMapClick}
          onMouseMove={onMapHover}
          onMouseLeave={() => setHoveredDistrict(null)}
          onMoveEnd={handleMove}
          interactiveLayerIds={interactiveLayerIds}
          attributionControl={false}
          reuseMaps={true}
        >
          {/* Native Mapbox Navigation (Zoom +/−, Compass), Fullscreen, Metric Scale Bar & Attribution */}
          <NavigationControl position="top-right" showCompass={true} />
          <FullscreenControl position="top-right" />
          <ScaleControl position="bottom-left" unit="metric" maxWidth={140} />
          <AttributionControl
            position="bottom-left"
            compact={true}
            customAttribution="REMA 2018 · geoBoundaries (CC BY 4.0) · Open-Meteo & Copernicus (CC BY 4.0) · NASA POWER"
          />

          {/* Marker for Selected Location */}
          {analyticsCoordinates && (
            <Marker
              longitude={analyticsCoordinates.lon}
              latitude={analyticsCoordinates.lat}
              anchor="bottom"
            >
              <div className="flex flex-col items-center pointer-events-none group -translate-y-1">
                <div className="bg-primary text-primary-foreground text-[10px] font-bold px-2 py-0.5 rounded-full shadow-lg whitespace-nowrap mb-1 flex items-center gap-1 border border-primary-foreground/20">
                  <MapPin className="h-3 w-3" />
                  <span>{selectedDistrict?.name ?? 'Selected'}</span>
                </div>
                <div className="relative flex items-center justify-center">
                  <span className="animate-ping absolute inline-flex h-4 w-4 rounded-full bg-primary opacity-75" />
                  <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-primary border-2 border-white shadow-md" />
                </div>
              </div>
            </Marker>
          )}

          {/* --- NASA GIBS LAYERS (Rwanda-applicable only) --- */}
          {renderGibsLayer('nasa-viirs-flood')}
          {renderGibsLayer('nasa-fire')}
          {renderGibsLayer('nasa-ndvi')}
          {renderGibsLayer('nasa-soil-moisture')}
          {renderGibsLayer('nasa-land-temp')}
          {renderGibsLayer('nasa-rainfall-anomaly')}

          {/* --- SENTINEL HUB WMTS LAYERS (only rendered when configured & selected) --- */}
          {sentinelHubAPI.isConfigured() && (
            <>
              {renderSentinelLayer('ndvi', sentinelHubAPI.getNDVITileURL())}
              {renderSentinelLayer('moisture-index', sentinelHubAPI.getMoistureIndexTileURL())}
              {renderSentinelLayer('ndwi', sentinelHubAPI.getNDWITileURL())}
              {renderSentinelLayer('false-color', sentinelHubAPI.getFalseColorTileURL())}
            </>
          )}

          {/* --- RWANDA ADM2 DISTRICT BOUNDARIES & REMA 2018 HISTORICAL CHOROPLETHS --- */}
          {filteredDistrictsGeoJson && showAnyDistrictLayer && (
            <Source
              id="rwanda-adm2-districts"
              type="geojson"
              data={filteredDistrictsGeoJson}
            >
              {/* Invisible/tinted hit layer for hover/click district detection */}
              <Layer
                id="rwanda-adm2-hit-fill"
                type="fill"
                paint={{
                  'fill-color': showNationalFlood
                    ? [
                        'case',
                        ['<', ['get', 'live_flood_score'], 0],
                        '#64748b',
                        [
                          'interpolate',
                          ['linear'],
                          ['get', 'live_flood_score'],
                          0.0, '#38bdf8',
                          0.4, '#f59e0b',
                          0.65, '#dc2626',
                          1.0, '#7f1d1d',
                        ],
                      ]
                    : showNationalDrought
                      ? [
                          'case',
                          ['<', ['get', 'live_drought_score'], 0],
                          '#64748b',
                          [
                            'interpolate',
                            ['linear'],
                            ['get', 'live_drought_score'],
                            0.0, '#22c55e',
                            0.4, '#eab308',
                            0.65, '#dc2626',
                            1.0, '#7f1d1d',
                          ],
                        ]
                      : showVulnerabilityChoropleth
                        ? [
                            'interpolate',
                            ['linear'],
                            ['get', 'rema2018_vulnerability'],
                            0.44, '#fef3c7',
                            0.48, '#fdba74',
                            0.52, '#f97316',
                            0.566, '#9a3412',
                          ]
                        : showExposureChoropleth
                          ? [
                              'interpolate',
                              ['linear'],
                              ['get', 'rema2018_exposure'],
                              0.31, '#e0f2fe',
                              0.36, '#7dd3fc',
                              0.41, '#0284c7',
                              0.452, '#1e3a8a',
                            ]
                          : '#2563eb',
                  'fill-opacity':
                    showNationalFlood ||
                    showNationalDrought ||
                    showVulnerabilityChoropleth ||
                    showExposureChoropleth
                      ? 0.58
                      : 0.03,
                }}
              />

              {/* ADM2 District Outlines */}
              {showAnyDistrictLayer && (
                <Layer
                  id="rwanda-adm2-outline"
                  type="line"
                  paint={{
                    'line-color': '#1e293b',
                    'line-width': 1.25,
                    'line-opacity': 0.85,
                  }}
                />
              )}

              {/* Highlighted Selected District Outline */}
              {selectedDistrict && (
                <Layer
                  id="rwanda-adm2-selected-outline"
                  type="line"
                  filter={['==', ['get', 'shapeName'], selectedDistrict.name]}
                  paint={{
                    'line-color': '#2563eb',
                    'line-width': 3,
                    'line-opacity': 1,
                  }}
                />
              )}

              {/* District Name Labels */}
              {showBoundaries && (
                <Layer
                  id="rwanda-adm2-labels"
                  type="symbol"
                  layout={{
                    'text-field': ['get', 'shapeName'],
                    'text-size': 11,
                    'text-font': ['DIN Pro Medium', 'Arial Unicode MS Regular'],
                    'text-allow-overlap': false,
                  }}
                  paint={{
                    'text-color': '#0f172a',
                    'text-halo-color': '#ffffff',
                    'text-halo-width': 1.5,
                  }}
                />
              )}
            </Source>
          )}

          {/* --- COUNTRY BOUNDARIES --- */}
          <Source id="country-boundaries" type="vector" url="mapbox://mapbox.country-boundaries-v1">
            <Layer
              id="country-borders"
              type="line"
              source-layer="country_boundaries"
              paint={{
                'line-color': '#000000',
                'line-width': 2,
                'line-opacity': 0.8,
              }}
              beforeId="waterway-label"
            />
          </Source>
        </Map>

        {/* Climate Risk, Future Predictions, Comparison & Agriculture Panel */}
        {showPopup && analyticsCoordinates && (
          <ClimateRiskPopup
            coordinates={analyticsCoordinates}
            onClose={() => setShowPopup(false)}
            timeRange={timeRange}
          />
        )}
      </div>
    </ErrorBoundary>
  );
}
