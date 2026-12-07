'use client';

import React, { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  X,
  RefreshCw,
  Info,
  CalendarDays,
  Sprout,
  BarChart3,
  Compass,
  Layers,
  MapPin,
  AlertCircle,
  Scale,
  GripVertical,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useResizablePanel } from '@/hooks/use-resizable-panel';
import { PANEL_SIZE_PRESETS } from '@/lib/utils/panel-resize';

import { useLocationAnalytics } from '@/hooks/use-location-analytics';
import { useLocationPredictions } from '@/hooks/use-location-predictions';
import { CurrentAssessmentCard, assessmentReport } from '@/components/current-assessment-card';
import { FuturePredictionsCard } from '@/components/future-predictions-card';
import { RiskComparisonCard } from '@/components/risk-comparison-card';
import { DownloadReportIconButton } from '@/components/download-report-button';
import { getProvinceForDistrict } from '@/lib/data/rwanda-districts';
import { useQuery } from '@tanstack/react-query';
import { getAgricultureRecommendations } from '@/lib/api/agriculture';

export interface ClimateRiskPopupProps {
  coordinates: {
    lat: number;
    lon: number;
  };
  onClose: () => void;
  timeRange?: string;
}

export function ClimateRiskPopup({ coordinates, onClose }: ClimateRiskPopupProps) {
  const [activeTab, setActiveTab] = useState('overview');
  const resize = useResizablePanel({
    edge: 'left',
    storageKey: PANEL_SIZE_PRESETS.climatePopup.storageKey,
    defaultWidth: PANEL_SIZE_PRESETS.climatePopup.defaultWidth,
    minWidth: PANEL_SIZE_PRESETS.climatePopup.minWidth,
    maxWidth: PANEL_SIZE_PRESETS.climatePopup.maxWidth,
    viewportRatioCap: PANEL_SIZE_PRESETS.climatePopup.viewportRatioCap,
  });
  const { lat, lon } = coordinates;
  const { data: a, isFetching: isRefreshing } = useLocationAnalytics(lat, lon);
  const { data: p } = useLocationPredictions(lat, lon);
  const locationName = a?.district.name;
  const province = locationName ? getProvinceForDistrict(locationName) : null;

  const {
    data: agriRecs,
    isLoading: agriLoading,
    error: agriError,
  } = useQuery({
    queryKey: ['agriculture', lat, lon, a?.terrain?.elevation, a?.spectral?.day, a?.spectral?.ndvi],
    enabled: activeTab === 'agriculture' && !!a?.terrain && !!a.spectral,
    retry: false,
    staleTime: 3600000,
    queryFn: () =>
      getAgricultureRecommendations({
        latitude: lat,
        longitude: lon,
        elevation: a!.terrain!.elevation,
        ndvi: a!.spectral!.ndvi,
      }),
  });

  return (
    <aside
      aria-label="Climate Risk, Future Predictions & Agriculture Panel"
      style={{ '--popup-width': `${resize.width}px` } as React.CSSProperties}
      className={cn(
        'absolute inset-x-0 bottom-0 top-12 sm:top-2 sm:left-auto sm:right-2 sm:bottom-2 z-30 w-full sm:w-[var(--popup-width)] max-w-full bg-background/95 backdrop-blur-md text-foreground rounded-t-2xl sm:rounded-2xl shadow-2xl border-t sm:border border-border flex flex-col overflow-hidden animate-in fade-in slide-in-from-right-6 duration-200',
        resize.isResizing && 'select-none'
      )}
    >
      {/* Left-Edge Drag-Resize Handle (Desktop/Tablet) */}
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize climate risk panel"
        aria-valuemin={resize.minWidth}
        aria-valuemax={resize.maxWidth}
        aria-valuenow={resize.width}
        tabIndex={0}
        title="Drag to resize panel (double-click to reset)"
        onPointerDown={resize.startResize}
        onKeyDown={resize.handleKeyDown}
        onDoubleClick={resize.resetWidth}
        className="hidden sm:flex group absolute top-0 left-0 h-full w-2.5 z-40 cursor-col-resize items-center justify-center focus:outline-none"
      >
        <div
          className={cn(
            'h-14 w-1.5 rounded-full bg-border group-hover:bg-primary/70 group-focus-visible:bg-primary transition-colors flex items-center justify-center',
            resize.isResizing && 'bg-primary'
          )}
        >
          <GripVertical className="h-3.5 w-3.5 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
        </div>
      </div>
      {/* Header Bar */}
      <div className="p-4 border-b flex-shrink-0 bg-background/80 backdrop-blur-sm space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-bold text-base tracking-tight text-foreground truncate">
                {locationName ? `${locationName} District` : 'Selected location'}
              </span>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-primary/10 text-primary border border-primary/20 flex items-center gap-1">
                {isRefreshing && <RefreshCw className="h-2.5 w-2.5 animate-spin" />}
                GIS Analysis
              </span>
            </div>
            {locationName && (
              <div className="flex items-center gap-1.5 text-xs text-primary font-medium">
                <MapPin className="h-3.5 w-3.5 flex-shrink-0" />
                <span className="truncate">
                  {locationName}
                  {province ? ` · ${province}` : ''} (geoBoundaries ADM2)
                </span>
              </div>
            )}
            <div className="text-xs text-muted-foreground flex items-center gap-2 font-mono flex-wrap">
              <span>
                {coordinates.lat.toFixed(4)}°, {coordinates.lon.toFixed(4)}°E
              </span>
              <span>•</span>
              <span>
                Elevation: {a?.terrain ? `${Math.round(a.terrain.elevation)} m` : 'unavailable'}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-1.5 flex-shrink-0">
            {a && <DownloadReportIconButton reportData={assessmentReport(a, p)} />}
            <Button
              onClick={onClose}
              variant="ghost"
              size="icon"
              className="h-8 w-8 rounded-full text-muted-foreground hover:text-foreground hover:bg-muted"
              aria-label="Close panel"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="grid grid-cols-4 w-full h-9 bg-muted/80 p-0.5 rounded-lg text-xs">
            <TabsTrigger
              value="overview"
              className="flex items-center gap-1 py-1 text-[11px] data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-sm"
            >
              <BarChart3 className="h-3.5 w-3.5 text-primary shrink-0" />
              <span>Current</span>
            </TabsTrigger>
            <TabsTrigger
              value="prediction30d"
              className="flex items-center gap-1 py-1 text-[11px] data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-sm"
            >
              <CalendarDays className="h-3.5 w-3.5 text-blue-500 shrink-0" />
              <span>Future</span>
            </TabsTrigger>
            <TabsTrigger
              value="compare"
              className="flex items-center gap-1 py-1 text-[11px] data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-sm"
            >
              <Scale className="h-3.5 w-3.5 text-violet-500 shrink-0" />
              <span>Compare</span>
            </TabsTrigger>
            <TabsTrigger
              value="agriculture"
              className="flex items-center gap-1 py-1 text-[11px] data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-sm"
            >
              <Sprout className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
              <span>Agri</span>
            </TabsTrigger>
          </TabsList>

          {/* TAB 1: CURRENT ENVIRONMENTAL ASSESSMENT */}
          <TabsContent value="overview" className="pt-3 focus-visible:outline-none">
            <CurrentAssessmentCard lat={lat} lon={lon} />
          </TabsContent>

          {/* TAB 2: DISTINCT PREDICTIVE WORKFLOWS (7-DAY FLOOD & 30-DAY DROUGHT) */}
          <TabsContent value="prediction30d" className="pt-3 focus-visible:outline-none">
            <FuturePredictionsCard lat={lat} lon={lon} />
          </TabsContent>

          {/* TAB 3: CURRENT ASSESSMENT VS FUTURE RISK CHANGE */}
          <TabsContent value="compare" className="pt-3 focus-visible:outline-none">
            <RiskComparisonCard lat={lat} lon={lon} compact />
          </TabsContent>

          {/* TAB 4: AGRICULTURE & VEGETATION RECOMMENDATIONS */}
          <TabsContent value="agriculture" className="space-y-4 pt-3 focus-visible:outline-none">
            {agriLoading ? (
              <div className="text-center py-6 text-xs text-muted-foreground">
                Loading Open-Meteo 16-day agro-meteorological forecast…
              </div>
            ) : agriRecs ? (
              <>
                <div className="p-3.5 rounded-xl bg-gradient-to-br from-emerald-500/10 via-background to-muted border border-emerald-500/30 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] uppercase font-bold text-emerald-500 flex items-center gap-1">
                      <Compass className="h-3.5 w-3.5" />
                      Agro-Ecological Classification
                    </span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-500 font-semibold">
                      {agriRecs.agroEcologicalZone.elevationRange}
                    </span>
                  </div>
                  <h4 className="font-bold text-sm text-foreground">
                    {agriRecs.agroEcologicalZone.name}
                  </h4>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {agriRecs.agroEcologicalZone.description}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-card border space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-foreground flex items-center gap-1.5">
                      <Layers className="h-3.5 w-3.5 text-teal-500" />
                      Modelled Agro-Weather (Open-Meteo 16-day Forecast)
                    </span>
                    <Badge
                      variant="outline"
                      className="text-[10px] text-teal-500 border-teal-500/30 capitalize"
                    >
                      {agriRecs.metrics.soilMoistureCategory.replace('_', ' ')}
                    </Badge>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center font-mono pt-1 text-[11px]">
                    <div className="p-1.5 rounded bg-muted/40 border">
                      <span className="text-[9px] text-muted-foreground block">FAO ET0 (mean)</span>
                      <strong className="text-foreground">
                        {agriRecs.metrics.faoEvapotranspirationMmDay} mm/day
                      </strong>
                    </div>
                    <div className="p-1.5 rounded bg-muted/40 border">
                      <span className="text-[9px] text-muted-foreground block">
                        0–1 cm Soil (model)
                      </span>
                      <strong className="text-foreground">
                        {agriRecs.metrics.soilMoistureIndex} m³/m³
                      </strong>
                    </div>
                    <div className="p-1.5 rounded bg-muted/40 border">
                      <span className="text-[9px] text-muted-foreground block">
                        16d Forecast Rain
                      </span>
                      <strong className="text-primary">
                        {agriRecs.metrics.shortTermRainSum16d} mm
                      </strong>
                    </div>
                  </div>

                  <div className="text-[11px] text-muted-foreground pt-1 border-t space-y-1">
                    <div>
                      <span>Sentinel-2 L2A NDVI ({a?.spectral?.day}): </span>
                      <strong className="text-foreground">
                        {agriRecs.vegetationCondition.ndviScore} (
                        {agriRecs.vegetationCondition.healthStatus})
                      </strong>
                      <span> • {agriRecs.vegetationCondition.biomassStatus}</span>
                    </div>
                    <p className="text-[10px]">
                      Uses Copernicus DEM GLO-90 elevation, Sentinel-2 L2A NDVI, and Open-Meteo
                      16-day NWP forecast (modelled 0–1 cm soil moisture, not a field soil probe).
                    </p>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      Illustrative Crop &amp; Vegetation Guidance
                    </span>
                    <span className="text-[10px] text-muted-foreground">Rule-based screening</span>
                  </div>

                  <div className="space-y-2">
                    {agriRecs.recommendedCrops.map((crop, idx) => (
                      <div
                        key={idx}
                        className="p-3 rounded-xl bg-card border border-border hover:border-emerald-500/40 transition-colors space-y-1.5 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <h5 className="font-bold text-foreground text-xs">{crop.name}</h5>
                          <div className="flex items-center gap-1.5">
                            <span className="text-[9px] uppercase px-1.5 py-0.5 rounded bg-muted text-muted-foreground font-mono">
                              {crop.category}
                            </span>
                            <Badge
                              className={`text-[9px] px-1.5 py-0.2 ${
                                crop.suitability === 'highly_recommended'
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-teal-700 text-white'
                              }`}
                            >
                              {crop.suitability.replace('_', ' ')}
                            </Badge>
                          </div>
                        </div>

                        <div className="flex items-center gap-4 text-[10px] text-muted-foreground font-mono">
                          <span>
                            Maturity:{' '}
                            <strong className="text-foreground">{crop.maturityPeriod}</strong>
                          </span>
                          <span>
                            Water Need:{' '}
                            <strong className="text-foreground capitalize">
                              {crop.waterRequirement}
                            </strong>
                          </span>
                        </div>

                        <p className="text-[11px] text-muted-foreground leading-relaxed">
                          {crop.notes}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-muted/40 border border-border space-y-2.5 text-xs">
                  <div className="flex items-center gap-2">
                    <Sprout className="h-4 w-4 text-emerald-500" />
                    <span className="font-bold text-foreground">
                      General Preparation Considerations
                    </span>
                  </div>

                  <div className="space-y-2 text-[11px]">
                    <div>
                      <span className="font-semibold text-emerald-500 block">
                        Sowing &amp; Planting Window:
                      </span>
                      <p className="text-muted-foreground">{agriRecs.advisory.plantingWindow}</p>
                    </div>

                    <div>
                      <span className="font-semibold text-foreground block">
                        Land Preparation &amp; Soil Conservation:
                      </span>
                      <ul className="list-disc pl-4 text-muted-foreground space-y-0.5">
                        {agriRecs.advisory.landPreparation.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    </div>

                    <div>
                      <span className="font-semibold text-foreground block">
                        Water &amp; Moisture Management:
                      </span>
                      <ul className="list-disc pl-4 text-muted-foreground space-y-0.5">
                        {agriRecs.advisory.soilAndMoistureCare.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    </div>

                    <div>
                      <span className="font-semibold text-amber-500 block">
                        Pest &amp; Disease Prevention:
                      </span>
                      <ul className="list-disc pl-4 text-muted-foreground space-y-0.5">
                        {agriRecs.advisory.pestAndDiseaseAlerts.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <div className="p-4 rounded-xl bg-muted/40 border text-xs text-muted-foreground space-y-2">
                <div className="flex items-center gap-2 text-foreground font-semibold">
                  <AlertCircle className="h-4 w-4 text-amber-500" />
                  <span>Agricultural guidance unavailable</span>
                </div>
                <p>
                  {agriError
                    ? 'External Open-Meteo agro-weather inputs were incomplete or unavailable.'
                    : 'Requires a quality-screened Sentinel-2 L2A NDVI observation, Copernicus DEM GLO-90 elevation, and complete Open-Meteo 16-day agro-weather series.'}
                </p>
                {a && !a.spectral && (
                  <p className="text-[11px]">Spectral status: {a.spectralReason}</p>
                )}
                {a && !a.terrain && (
                  <p className="text-[11px]">
                    Terrain status: Open-Meteo elevation unavailable for this coordinate.
                  </p>
                )}
              </div>
            )}
          </TabsContent>
        </Tabs>

        {/* Footer info & timestamp */}
        <div className="flex items-center justify-between text-[10px] text-muted-foreground pt-3 border-t">
          <div className="flex items-center gap-1">
            <Info className="h-3 w-3" />
            <span>NASA POWER · Open-Meteo · Sentinel Hub · REMA 2018</span>
          </div>
          <span>
            {a?.asOf ? `Climate data through ${a.asOf}` : 'Climate observations unavailable'}
          </span>
        </div>
      </div>
    </aside>
  );
}

export default ClimateRiskPopup;
