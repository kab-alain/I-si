'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { getMapLayerById } from '@/lib/data/map-layers';

interface MapLegendProps {
  selectedLayers: string[];
}

export function MapLegend({ selectedLayers }: MapLegendProps) {
  const activeDefinitions = selectedLayers
    .map((id) => getMapLayerById(id))
    .filter((item): item is NonNullable<typeof item> => Boolean(item));

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">Map Legend &amp; Provenance</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {activeDefinitions.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            Select map layers above to inspect their units, spatial resolution, temporal coverage,
            and color scales.
          </p>
        ) : (
          activeDefinitions.map((layer) => (
            <div key={layer.id} className="space-y-2 border-b pb-3 last:border-b-0 last:pb-0">
              <div className="flex items-start justify-between gap-2">
                <h4 className="text-xs font-semibold leading-tight">{layer.name}</h4>
                <Badge variant="outline" className="text-[9px] shrink-0">
                  {layer.categoryLabel}
                </Badge>
              </div>
              <p className="text-[10px] text-muted-foreground font-mono">
                {layer.provider} · {layer.resolution}
              </p>
              <p className="text-[10px] text-muted-foreground">
                <strong>Units:</strong> {layer.units} · <strong>Coverage:</strong> {layer.temporalCoverage}
              </p>
              <div className="space-y-1 pt-0.5">
                {layer.legendItems.map((item, index) => (
                  <div key={index} className="flex items-center space-x-2">
                    <div
                      className="w-3.5 h-3.5 rounded-sm border border-border shrink-0"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="text-[11px] text-muted-foreground">{item.label}</span>
                  </div>
                ))}
              </div>
              <p className="text-[10px] text-muted-foreground italic leading-snug">
                Limitation: {layer.limitations}
              </p>
            </div>
          ))
        )}

        <div className="rounded-lg border bg-muted/30 p-2.5 space-y-1 text-[10px] text-muted-foreground">
          <p className="font-semibold text-foreground">Analytical Distinctions</p>
          <p>• <strong>Map overlays</strong> display boundaries, dated REMA 2018 baselines, or recent satellite observations.</p>
          <p>• <strong>Point selection</strong> computes current hazard screens (<code>ISI-hazard-screen-v1</code>) separately from experimental future predictions (7-day flood &amp; 30-day drought).</p>
        </div>
      </CardContent>
    </Card>
  );
}
