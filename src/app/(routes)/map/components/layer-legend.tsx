'use client';

import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ChevronDown, ChevronUp, Info } from 'lucide-react';
import { gibsLegends } from '@/lib/api/nasa-gibs-legends';
import type { GibsLayerKey } from '@/lib/api/nasa-gibs';
import { getMapLayerById } from '@/lib/data/map-layers';

interface LayerLegendProps {
  selectedLayers: string[];
}

export function LayerLegend({ selectedLayers }: LayerLegendProps) {
  const [expanded, setExpanded] = useState(true);
  const [imageErrors, setImageErrors] = useState<Set<string>>(new Set());

  const layersWithLegends = selectedLayers.filter(
    (layerId) => layerId.startsWith('nasa-') && gibsLegends.hasLegend(layerId as GibsLayerKey)
  );

  if (layersWithLegends.length === 0) return null;

  const handleImageError = (layerId: string) => {
    setImageErrors((prev) => new Set(prev).add(layerId));
  };

  return (
    <Card className="absolute bottom-4 right-4 w-72 sm:w-80 max-h-[420px] overflow-hidden shadow-lg z-10 bg-background/95 backdrop-blur">
      <CardHeader className="py-2.5 px-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Info className="h-4 w-4 text-primary" />
            <CardTitle className="text-xs font-semibold">NASA GIBS Satellite Legends</CardTitle>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setExpanded(!expanded)}
            className="h-7 w-7 p-0"
            aria-label={expanded ? 'Collapse legend' : 'Expand legend'}
          >
            {expanded ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
          </Button>
        </div>
      </CardHeader>

      {expanded && (
        <CardContent className="space-y-3 max-h-[340px] overflow-y-auto px-3 pb-3">
          {layersWithLegends.map((layerId) => {
            const layerKey = layerId as GibsLayerKey;
            const metadata = gibsLegends.getLegendMetadata(layerKey);
            const registryLayer = getMapLayerById(layerId);
            const hasError = imageErrors.has(layerId);
            const unit = metadata && 'unit' in metadata ? metadata.unit : undefined;

            const legendUrl = hasError
              ? gibsLegends.getDynamicLegendUrl(layerKey)
              : gibsLegends.getLegendUrl(layerKey, { format: 'png', orientation: 'horizontal' });

            return (
              <div key={layerId} className="space-y-1.5 border-b pb-2.5 last:border-b-0">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold truncate">
                      {registryLayer?.name ?? metadata?.layerName.replace(/_/g, ' ')}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {registryLayer?.resolution ?? metadata?.description}
                    </p>
                    {unit && (
                      <Badge variant="outline" className="mt-1 text-[10px]">
                        Unit: {unit}
                      </Badge>
                    )}
                  </div>
                  <Badge variant="secondary" className="text-[10px] shrink-0">
                    {metadata?.type}
                  </Badge>
                </div>

                {legendUrl && !hasError && (
                  <div className="bg-muted/30 rounded p-1.5">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={legendUrl}
                      alt={`NASA GIBS colorbar for ${registryLayer?.name ?? metadata?.layerName}`}
                      className="w-full h-auto"
                      onError={() => handleImageError(layerId)}
                      loading="lazy"
                    />
                  </div>
                )}

                {hasError && registryLayer && (
                  <div className="space-y-1 pt-1">
                    {registryLayer.legendItems.map((item, idx) => (
                      <div key={idx} className="flex items-center gap-1.5 text-[11px]">
                        <span
                          className="inline-block w-3 h-3 rounded-sm border border-border"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="text-muted-foreground">{item.label}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          <div className="pt-1 border-t">
            <p className="text-[10px] text-muted-foreground">
              Satellite tiles &amp; colorbars provided by{' '}
              <a
                href="https://nasa-gibs.github.io/gibs-api-docs/"
                target="_blank"
                rel="noopener noreferrer"
                className="underline hover:text-foreground"
              >
                NASA GIBS
              </a>
              .
            </p>
          </div>
        </CardContent>
      )}
    </Card>
  );
}
