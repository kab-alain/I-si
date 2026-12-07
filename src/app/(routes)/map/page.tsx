'use client';

import { useState, useCallback } from 'react';
import { Navigation } from '@/components/navigation';
import { MapContainer } from './components/map-container';
import { LayerControls } from './components/layer-controls';
import { MapLegend } from './components/map-legend';
import { RiskSummary } from './components/risk-summary';
import { LocationDataPanel } from './components/location-data-panel';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import {
  SlidersHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  GripVertical,
  ChevronUp,
  ChevronDown,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { AuthGuard } from '@/components/auth-guard';
import { DEFAULT_ACTIVE_MAP_LAYERS } from '@/lib/data/map-layers';
import {
  getDistrictByName,
  type RwandaDistrictOption,
  type RwandaProvince,
} from '@/lib/data/rwanda-districts';
import { useResizablePanel } from '@/hooks/use-resizable-panel';
import { PANEL_SIZE_PRESETS } from '@/lib/utils/panel-resize';

export default function MapPage() {
  const [selectedLayers, setSelectedLayers] = useState<string[]>([...DEFAULT_ACTIVE_MAP_LAYERS]);
  const [selectedTimeRange, setSelectedTimeRange] = useState('30d');
  const [mapStyle, setMapStyle] = useState('streets-v12');
  const [desktopSidebarCollapsed, setDesktopSidebarCollapsed] = useState(false);
  const [mobileSheetState, setMobileSheetState] = useState<'closed' | 'half' | 'full'>('closed');
  const [selectedProvince, setSelectedProvince] = useState<RwandaProvince | 'All'>('All');
  const [selectedDistrict, setSelectedDistrict] = useState<RwandaDistrictOption | null>(null);
  const [resetSignal, setResetSignal] = useState(0);

  const sidebarResize = useResizablePanel({
    edge: 'right',
    storageKey: PANEL_SIZE_PRESETS.mapSidebar.storageKey,
    defaultWidth: PANEL_SIZE_PRESETS.mapSidebar.defaultWidth,
    minWidth: PANEL_SIZE_PRESETS.mapSidebar.minWidth,
    maxWidth: PANEL_SIZE_PRESETS.mapSidebar.maxWidth,
    viewportRatioCap: PANEL_SIZE_PRESETS.mapSidebar.viewportRatioCap,
  });

  const handleProvinceChange = useCallback((province: RwandaProvince | 'All') => {
    setSelectedProvince(province);
    setSelectedDistrict((prev) =>
      prev && province !== 'All' && prev.province !== province ? null : prev
    );
  }, []);

  const handleDistrictSelect = useCallback((district: RwandaDistrictOption) => {
    setSelectedDistrict(district);
    setSelectedProvince(district.province);
    setMobileSheetState('closed');
  }, []);

  const handleDistrictDetected = useCallback((districtName: string | null) => {
    if (!districtName) {
      setSelectedDistrict(null);
      return;
    }
    const found = getDistrictByName(districtName);
    if (found) {
      setSelectedDistrict(found);
      setSelectedProvince(found.province);
    }
  }, []);

  const handleResetView = useCallback(() => {
    setSelectedProvince('All');
    setSelectedDistrict(null);
    setResetSignal((n) => n + 1);
  }, []);

  const sidebarTabsContent = (
    <Tabs defaultValue="layers" className="w-full">
      <TabsList className="grid w-full grid-cols-3">
        <TabsTrigger value="layers">Layers</TabsTrigger>
        <TabsTrigger value="location">Location</TabsTrigger>
        <TabsTrigger value="analysis">Analysis</TabsTrigger>
      </TabsList>

      <TabsContent value="layers" className="space-y-4">
        <LayerControls
          selectedLayers={selectedLayers}
          onLayersChange={setSelectedLayers}
          timeRange={selectedTimeRange}
          onTimeRangeChange={setSelectedTimeRange}
          mapStyle={mapStyle}
          onMapStyleChange={setMapStyle}
          selectedProvince={selectedProvince}
          onProvinceChange={handleProvinceChange}
          selectedDistrictName={selectedDistrict?.name ?? null}
          onDistrictSelect={handleDistrictSelect}
          onResetView={handleResetView}
        />
        <MapLegend selectedLayers={selectedLayers} />
      </TabsContent>

      <TabsContent value="location" className="space-y-4">
        <LocationDataPanel />
      </TabsContent>

      <TabsContent value="analysis" className="space-y-4">
        <RiskSummary />
      </TabsContent>
    </Tabs>
  );

  return (
    <div className="min-h-screen bg-background">
      <Navigation />

      <AuthGuard>
        <div
          className={cn(
            'relative flex flex-col md:flex-row h-[calc(100vh-4rem)] max-h-[calc(100vh-4rem)] overflow-hidden',
            sidebarResize.isResizing && 'select-none cursor-col-resize'
          )}
        >
          {/* Mobile Bottom-Sheet Open Trigger */}
          {mobileSheetState === 'closed' && (
            <div className="md:hidden absolute top-3 left-3 z-30">
              <Button
                variant="default"
                size="sm"
                onClick={() => setMobileSheetState('half')}
                className="shadow-lg text-xs gap-1.5 bg-background/95 text-foreground border border-border backdrop-blur hover:bg-background"
                aria-label="Open map controls"
              >
                <SlidersHorizontal className="h-3.5 w-3.5 text-primary" />
                <span>Map Controls</span>
              </Button>
            </div>
          )}

          {/* Desktop Expand Sidebar Trigger (when collapsed) */}
          {desktopSidebarCollapsed && (
            <div className="hidden md:block absolute top-3 left-3 z-30">
              <Button
                variant="default"
                size="sm"
                onClick={() => setDesktopSidebarCollapsed(false)}
                className="shadow-lg text-xs gap-1.5 bg-background/95 text-foreground border border-border backdrop-blur hover:bg-background"
                aria-label="Expand map sidebar"
              >
                <PanelLeftOpen className="h-4 w-4 text-primary" />
                <span>Controls</span>
              </Button>
            </div>
          )}

          {/* Desktop & Tablet Resizable Collapsible Sidebar */}
          {!desktopSidebarCollapsed && (
            <aside
              aria-label="Climate Risk Map Controls Sidebar"
              style={{ width: `${sidebarResize.width}px` }}
              className="hidden md:flex md:flex-col relative shrink-0 border-r bg-background h-full z-20"
            >
              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h1 className="text-xl font-bold mb-1">Climate Risk Map</h1>
                    <p className="text-xs text-muted-foreground">
                      Explore Rwanda ADM2 boundaries, REMA 2018 baselines, satellite conditions,
                      current hazard assessments, and experimental future predictions separately.
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setDesktopSidebarCollapsed(true)}
                    title="Collapse sidebar"
                    aria-label="Collapse map sidebar"
                    className="h-8 w-8 shrink-0 text-muted-foreground hover:text-foreground"
                  >
                    <PanelLeftClose className="h-4 w-4" />
                  </Button>
                </div>

                {sidebarTabsContent}
              </div>

              {/* Right-Edge Drag-Resize Handle */}
              <div
                role="separator"
                aria-orientation="vertical"
                aria-label="Resize map sidebar"
                aria-valuemin={sidebarResize.minWidth}
                aria-valuemax={sidebarResize.maxWidth}
                aria-valuenow={sidebarResize.width}
                tabIndex={0}
                title="Drag to resize sidebar (double-click to reset)"
                onPointerDown={sidebarResize.startResize}
                onKeyDown={sidebarResize.handleKeyDown}
                onDoubleClick={sidebarResize.resetWidth}
                className={cn(
                  'group absolute top-0 right-0 h-full w-2 translate-x-1/2 z-30 cursor-col-resize flex items-center justify-center focus:outline-none',
                  sidebarResize.isResizing && 'bg-primary/20'
                )}
              >
                <div
                  className={cn(
                    'h-12 w-1.5 rounded-full bg-border group-hover:bg-primary/70 group-focus-visible:bg-primary transition-colors flex items-center justify-center',
                    sidebarResize.isResizing && 'bg-primary'
                  )}
                >
                  <GripVertical className="h-3.5 w-3.5 text-muted-foreground group-hover:text-primary-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                </div>
              </div>
            </aside>
          )}

          {/* Mobile Responsive Bottom Sheet (keeps map visible in half height) */}
          {mobileSheetState !== 'closed' && (
            <aside
              aria-label="Mobile Map Controls Sheet"
              className={cn(
                'md:hidden absolute inset-x-0 bottom-0 z-30 bg-background/98 backdrop-blur-md border-t border-border rounded-t-2xl shadow-2xl flex flex-col transition-all duration-200',
                mobileSheetState === 'half' ? 'h-[54%]' : 'h-[86%]'
              )}
            >
              {/* Sheet Drag/Toggle Header */}
              <div className="flex items-center justify-between px-4 py-2.5 border-b shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <SlidersHorizontal className="h-4 w-4 text-primary shrink-0" />
                  <span className="font-semibold text-sm truncate">Climate Risk Map Controls</span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    onClick={() =>
                      setMobileSheetState((s) => (s === 'half' ? 'full' : 'half'))
                    }
                    aria-label={
                      mobileSheetState === 'half'
                        ? 'Expand controls sheet'
                        : 'Shrink controls sheet'
                    }
                    title={mobileSheetState === 'half' ? 'Expand' : 'Half height'}
                  >
                    {mobileSheetState === 'half' ? (
                      <ChevronUp className="h-4 w-4" />
                    ) : (
                      <ChevronDown className="h-4 w-4" />
                    )}
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    onClick={() => setMobileSheetState('closed')}
                    aria-label="Close map controls"
                    title="Show Map"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-4">{sidebarTabsContent}</div>
            </aside>
          )}

          {/* Map Area */}
          <div className="flex-1 relative h-full min-w-0 w-full overflow-hidden">
            <MapContainer
              selectedLayers={selectedLayers}
              timeRange={selectedTimeRange}
              mapStyle={mapStyle}
              selectedProvince={selectedProvince}
              selectedDistrict={selectedDistrict}
              resetSignal={resetSignal}
              onDistrictDetected={handleDistrictDetected}
            />
          </div>
        </div>
      </AuthGuard>
    </div>
  );
}
