'use client';

import { CurrentAssessmentCard } from '@/components/current-assessment-card';
import { Button } from '@/components/ui/button';
import { GripVertical, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useResizablePanel } from '@/hooks/use-resizable-panel';
import { PANEL_SIZE_PRESETS } from '@/lib/utils/panel-resize';

export function LocationAnalyticsPanel({
  lat,
  lon,
  onClose,
}: {
  lat: number;
  lon: number;
  onClose: () => void;
}) {
  const resize = useResizablePanel({
    edge: 'left',
    storageKey: PANEL_SIZE_PRESETS.locationPanel.storageKey,
    defaultWidth: PANEL_SIZE_PRESETS.locationPanel.defaultWidth,
    minWidth: PANEL_SIZE_PRESETS.locationPanel.minWidth,
    maxWidth: PANEL_SIZE_PRESETS.locationPanel.maxWidth,
    viewportRatioCap: PANEL_SIZE_PRESETS.locationPanel.viewportRatioCap,
  });

  return (
    <aside
      aria-label="Location Assessment Panel"
      style={{ '--panel-width': `${resize.width}px` } as React.CSSProperties}
      className={cn(
        'absolute top-4 right-3 sm:right-4 z-20 w-[calc(100%-1.5rem)] sm:w-[var(--panel-width)] max-w-[calc(100%-1.5rem)] max-h-[85%] overflow-y-auto rounded-xl border border-border bg-background shadow-lg',
        resize.isResizing && 'select-none'
      )}
    >
      {/* Left-Edge Drag-Resize Handle (Desktop/Tablet) */}
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize location assessment panel"
        aria-valuemin={resize.minWidth}
        aria-valuemax={resize.maxWidth}
        aria-valuenow={resize.width}
        tabIndex={0}
        title="Drag to resize panel (double-click to reset)"
        onPointerDown={resize.startResize}
        onKeyDown={resize.handleKeyDown}
        onDoubleClick={resize.resetWidth}
        className="hidden sm:flex group absolute top-0 left-0 h-full w-2 -translate-x-1/2 z-30 cursor-col-resize items-center justify-center focus:outline-none"
      >
        <div
          className={cn(
            'h-12 w-1.5 rounded-full bg-border group-hover:bg-primary/70 group-focus-visible:bg-primary transition-colors flex items-center justify-center',
            resize.isResizing && 'bg-primary'
          )}
        >
          <GripVertical className="h-3.5 w-3.5 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
        </div>
      </div>

      <Button
        className="float-right m-1"
        size="icon"
        variant="ghost"
        aria-label="Close assessment"
        onClick={onClose}
      >
        <X className="h-4 w-4" />
      </Button>
      <CurrentAssessmentCard lat={lat} lon={lon} />
    </aside>
  );
}
