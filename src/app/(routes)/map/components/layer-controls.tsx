'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Satellite, Map as MapIcon, Filter, RotateCcw } from 'lucide-react';
import {
  MAP_LAYER_CATEGORY_META,
  MAP_LAYER_CATEGORY_ORDER,
  MAP_LAYERS,
  getMapLayersByCategory,
} from '@/lib/data/map-layers';
import {
  RWANDA_PROVINCES,
  getDistrictsByProvince,
  type RwandaDistrictOption,
  type RwandaProvince,
} from '@/lib/data/rwanda-districts';
import { sentinelHubAPI } from '@/lib/api/sentinel-hub';

interface LayerControlsProps {
  selectedLayers: string[];
  onLayersChange: (layers: string[]) => void;
  timeRange: string;
  onTimeRangeChange: (range: string) => void;
  mapStyle: string;
  onMapStyleChange: (style: string) => void;
  selectedProvince: RwandaProvince | 'All';
  onProvinceChange: (province: RwandaProvince | 'All') => void;
  selectedDistrictName: string | null;
  onDistrictSelect: (district: RwandaDistrictOption) => void;
  onResetView: () => void;
}

const timeRanges = [
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
  { value: '90d', label: 'Last 90 days' },
  { value: '1y', label: 'Last year' },
  { value: '5y', label: 'Last 5 years' },
];

const mapStyles = [
  { value: 'streets-v12', label: 'Street Map', icon: MapIcon },
  { value: 'satellite-v9', label: 'Satellite', icon: Satellite },
  { value: 'satellite-streets-v12', label: 'Hybrid', icon: Satellite },
];

const CHOROPLETH_IDS = new Set([
  'rema-2018-vulnerability',
  'rema-2018-exposure',
  'national-flood-risk',
  'national-drought-risk',
]);

export function LayerControls({
  selectedLayers,
  onLayersChange,
  timeRange,
  onTimeRangeChange,
  mapStyle,
  onMapStyleChange,
  selectedProvince,
  onProvinceChange,
  selectedDistrictName,
  onDistrictSelect,
  onResetView,
}: LayerControlsProps) {
  const availableDistricts = getDistrictsByProvince(selectedProvince);

  const handleLayerToggle = (layerId: string, checked: boolean) => {
    if (checked) {
      // Keep REMA 2018 vulnerability & exposure choropleths mutually exclusive for map readability
      const base = CHOROPLETH_IDS.has(layerId)
        ? selectedLayers.filter((id) => !CHOROPLETH_IDS.has(id))
        : selectedLayers;
      onLayersChange(Array.from(new Set([...base, layerId])));
    } else {
      onLayersChange(selectedLayers.filter((id) => id !== layerId));
    }
  };

  return (
    <div className="space-y-4">
      {/* Geographical Filter (Province & District ADM2) */}
      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="text-base flex items-center gap-1.5">
              <Filter className="h-4 w-4 text-primary" />
              Geographical Filter
            </CardTitle>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs gap-1"
              onClick={onResetView}
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">Province</label>
            <Select
              value={selectedProvince}
              onValueChange={(v) => onProvinceChange(v as RwandaProvince | 'All')}
            >
              <SelectTrigger className="h-8 text-xs">
                <SelectValue placeholder="All provinces" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="All">All Provinces (30 districts)</SelectItem>
                {RWANDA_PROVINCES.map((prov) => (
                  <SelectItem key={prov} value={prov}>
                    {prov}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">
              District (ADM2)
            </label>
            <Select
              value={selectedDistrictName ?? ''}
              onValueChange={(name) => {
                const match = availableDistricts.find((d) => d.name === name);
                if (match) onDistrictSelect(match);
              }}
            >
              <SelectTrigger className="h-8 text-xs">
                <SelectValue placeholder="Jump to a Rwanda district…" />
              </SelectTrigger>
              <SelectContent>
                {availableDistricts.map((district) => (
                  <SelectItem key={district.name} value={district.name}>
                    {district.name} ({district.province.replace(' Province', '')})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <p className="text-[11px] text-muted-foreground">
            Selecting a district centers the map on its verified ADM2 interior point and loads
            current hazard screening and experimental future predictions.
          </p>
        </CardContent>
      </Card>

      {/* Base Map Style */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Base Map Style</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-3 gap-2">
            {mapStyles.map((style) => {
              const Icon = style.icon;
              return (
                <button
                  key={style.value}
                  type="button"
                  onClick={() => onMapStyleChange(style.value)}
                  className={`flex flex-col items-center justify-center p-2.5 rounded-lg border-2 transition-all ${
                    mapStyle === style.value
                      ? 'border-primary bg-primary/10'
                      : 'border-muted hover:border-primary/50'
                  }`}
                >
                  <Icon className="h-4 w-4 mb-1" />
                  <span className="text-xs font-medium">{style.label}</span>
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Categorized GIS Data Layers */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">GIS Data Layers</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          {MAP_LAYER_CATEGORY_ORDER.map((category) => {
            const categoryLayers = getMapLayersByCategory(category);
            if (categoryLayers.length === 0) return null;
            const meta = MAP_LAYER_CATEGORY_META[category];

            return (
              <div key={category} className="space-y-3">
                <div className="border-b pb-1.5 space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-semibold uppercase tracking-wide text-foreground">
                      {meta.title}
                    </h4>
                    <Badge variant="outline" className="text-[10px] font-normal">
                      {meta.badge}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-muted-foreground">{meta.description}</p>
                </div>

                {categoryLayers.map((layer) => {
                  const isSentinel = Boolean(layer.sentinelLayer);
                  const isConfigured =
                    !isSentinel || sentinelHubAPI.isLayerConfigured(layer.sentinelLayer!);
                  const isSelected = selectedLayers.includes(layer.id) && isConfigured;

                  return (
                    <div
                      key={layer.id}
                      className={`flex items-start space-x-2.5 ${
                        !isConfigured ? 'opacity-60' : ''
                      }`}
                    >
                      <Checkbox
                        id={layer.id}
                        checked={isSelected}
                        disabled={!isConfigured}
                        onCheckedChange={(checked) =>
                          handleLayerToggle(layer.id, checked === true)
                        }
                      />
                      <div className="flex-1 min-w-0">
                        <label
                          htmlFor={layer.id}
                          className={isConfigured ? 'cursor-pointer block' : 'cursor-not-allowed block'}
                        >
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-medium leading-tight">{layer.name}</span>
                            {!isConfigured && (
                              <Badge variant="secondary" className="text-[9px] px-1 py-0">
                                WMTS unconfigured
                              </Badge>
                            )}
                          </div>
                          <p className="text-[11px] text-muted-foreground mt-0.5 leading-snug">
                            {layer.description}
                          </p>
                          <p className="text-[10px] text-muted-foreground/80 font-mono mt-0.5">
                            {layer.resolution} · {layer.temporalCoverage}
                          </p>
                        </label>
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* Historical Context Time Range */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Analysis Window</CardTitle>
        </CardHeader>
        <CardContent className="space-y-1.5">
          <Select value={timeRange} onValueChange={onTimeRangeChange}>
            <SelectTrigger className="h-8 text-xs">
              <SelectValue placeholder="Select time range" />
            </SelectTrigger>
            <SelectContent>
              {timeRanges.map((range) => (
                <SelectItem key={range.value} value={range.value}>
                  {range.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-[10px] text-muted-foreground">
            Current hazard screens always use the latest complete 7d/30d NASA POWER window;
            predictions use 7-day flood and 30-day drought horizons.
          </p>
        </CardContent>
      </Card>

      {/* Active Layers Summary */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Active Layers ({selectedLayers.length})</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-1.5">
            {selectedLayers.length === 0 ? (
              <Badge variant="secondary" className="text-xs">
                No layers selected
              </Badge>
            ) : (
              selectedLayers.map((layerId) => {
                const layer = MAP_LAYERS.find((l) => l.id === layerId);
                return (
                  <Badge key={layerId} variant="default" className="text-[11px]">
                    {layer?.name || layerId}
                  </Badge>
                );
              })
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
