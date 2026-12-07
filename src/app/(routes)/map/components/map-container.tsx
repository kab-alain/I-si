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
import { X, Locate, MapPin } from 'lucide-react';
import { Button } from '@/components/ui/button';
import toast from 'react-hot-toast';
import { sentinelHubAPI } from '@/lib/api/sentinel-hub';
import { gibsClient, GibsLayerKey, GIBS_DATASETS } from '@/lib/api/nasa-gibs';
import { useGeolocation } from '@/hooks/use-geolocation';
import { LocationAnalyticsPanel } from '@/components/location-analytics-panel';
import { ClimateRiskPopup } from '@/components/ClimateRiskPopup';
import { LayerLegend } from './layer-legend';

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

  const filteredDistrictsGeoJson = useMemo(() => {
    if (!districtsGeoJson) return null;
    if (!selectedProvince || selectedProvince === 'All') return districtsGeoJson;
    return {
      ...districtsGeoJson,
      features: districtsGeoJson.features.filter(
        (f) => f.properties.province === selectedProvince
      ),
    };
  }, [districtsGeoJson, selectedProvince]);

  const showBoundaries = selectedLayers.includes('rwanda-adm2-boundaries');
  const showVulnerabilityChoropleth = selectedLayers.includes('rema-2018-vulnerability');
  const showExposureChoropleth = selectedLayers.includes('rema-2018-exposure');
  const showAnyDistrictLayer =
    showBoundaries || showVulnerabilityChoropleth || showExposureChoropleth;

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
        </div>

        {/* Hovered District REMA 2018 Context Tooltip */}
        {hoveredDistrict && showAnyDistrictLayer && (
          <div className="hidden sm:block absolute bottom-16 left-4 z-10 max-w-xs rounded-lg border bg-background/95 backdrop-blur px-3 py-2 shadow-lg text-xs pointer-events-none">
            <p className="font-semibold text-foreground">
              {hoveredDistrict.name} District · {hoveredDistrict.province}
            </p>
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
                  'fill-color': showVulnerabilityChoropleth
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
                    showVulnerabilityChoropleth || showExposureChoropleth ? 0.55 : 0.03,
                }}
              />

              {/* ADM2 District Outlines */}
              {(showBoundaries || showVulnerabilityChoropleth || showExposureChoropleth) && (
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
