'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Bot, X, Minimize2, Maximize2, GripVertical } from 'lucide-react';
import { useAuthStore } from '@/lib/store/auth-store';
import { ClimateChat } from './climate-chat';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { useResizablePanel } from '@/hooks/use-resizable-panel';
import { computeResizedHeight, PANEL_SIZE_PRESETS } from '@/lib/utils/panel-resize';

interface GlobalAIAssistantProps {
  defaultOpen?: boolean;
}

export function GlobalAIAssistant({ defaultOpen = false }: GlobalAIAssistantProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const [isMinimized, setIsMinimized] = useState(false);
  const [agent, setAgent] = useState<'climateAnalyst' | 'floodRiskAssessor' | 'agriculturalAdvisor'>('climateAnalyst');
  const [height, setHeight] = useState<number>(PANEL_SIZE_PRESETS.aiAssistant.defaultHeight);
  const [isHeightResizing, setIsHeightResizing] = useState(false);
  const heightDragRef = useRef<{ y: number; startHeight: number } | null>(null);
  const { isAuthenticated, setAuthModalOpen } = useAuthStore();
  const pathname = usePathname();

  const widthResize = useResizablePanel({
    edge: 'left',
    storageKey: PANEL_SIZE_PRESETS.aiAssistant.storageKey,
    defaultWidth: PANEL_SIZE_PRESETS.aiAssistant.defaultWidth,
    minWidth: PANEL_SIZE_PRESETS.aiAssistant.minWidth,
    maxWidth: PANEL_SIZE_PRESETS.aiAssistant.maxWidth,
    viewportRatioCap: PANEL_SIZE_PRESETS.aiAssistant.viewportRatioCap,
  });

  // Set context-aware agent based on current page
  useEffect(() => {
    if (pathname?.includes('/insights')) {
      setAgent('climateAnalyst');
    } else if (pathname?.includes('/map')) {
      setAgent('floodRiskAssessor');
    } else {
      setAgent('climateAnalyst');
    }
  }, [pathname]);

  const startHeightResize = useCallback(
    (event: React.PointerEvent<HTMLElement>) => {
      event.preventDefault();
      heightDragRef.current = { y: event.clientY, startHeight: height };
      setIsHeightResizing(true);

      const onMove = (moveEvent: PointerEvent) => {
        if (!heightDragRef.current) return;
        const deltaY = moveEvent.clientY - heightDragRef.current.y;
        setHeight(
          computeResizedHeight(
            heightDragRef.current.startHeight,
            deltaY,
            PANEL_SIZE_PRESETS.aiAssistant.minHeight,
            PANEL_SIZE_PRESETS.aiAssistant.maxHeight,
            window.innerHeight
          )
        );
      };

      const onUp = () => {
        heightDragRef.current = null;
        setIsHeightResizing(false);
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    },
    [height]
  );

  // Toggle open/close
  const handleToggle = () => {
    if (!isAuthenticated) { setAuthModalOpen(true); return; }
    if (isMinimized) {
      setIsMinimized(false);
    } else {
      setIsOpen(!isOpen);
    }
  };

  // Minimize
  const handleMinimize = () => {
    setIsMinimized(!isMinimized);
  };

  return (
    <>
      {/* Floating Button */}
      {!isOpen && (
        <div className="fixed bottom-6 right-6 z-50">
          <Button
            onClick={handleToggle}
            size="lg"
            aria-label="Open Climate AI Assistant"
            className="h-14 w-14 rounded-full shadow-2xl hover:scale-110 transition-transform bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700"
          >
            <Bot className="h-6 w-6" />
          </Button>
          <div className="absolute -top-1 -right-1 h-4 w-4 bg-green-500 rounded-full border-2 border-background animate-pulse" />
        </div>
      )}

      {/* Chat Panel */}
      {isOpen && isAuthenticated && (
        <div
          style={
            isMinimized
              ? undefined
              : ({
                  '--ai-width': `${widthResize.width}px`,
                  '--ai-height': `${height}px`,
                } as React.CSSProperties)
          }
          className={cn(
            'fixed z-50',
            isMinimized
              ? 'bottom-4 right-4 sm:bottom-6 sm:right-6 w-72 sm:w-80 h-16 transition-all duration-200'
              : 'bottom-3 right-3 sm:bottom-6 sm:right-6 w-[calc(100vw-1.5rem)] sm:w-[var(--ai-width)] h-[min(78vh,var(--ai-height))] max-w-[calc(100vw-1.5rem)] max-h-[calc(100vh-5rem)]',
            (widthResize.isResizing || isHeightResizing) && 'select-none'
          )}
        >
          <Card className="relative h-full w-full shadow-2xl border-2 overflow-hidden">
            {!isMinimized && (
              <>
                {/* Left-Edge Horizontal Resize Handle */}
                <div
                  role="separator"
                  aria-orientation="vertical"
                  aria-label="Resize AI assistant width"
                  aria-valuemin={widthResize.minWidth}
                  aria-valuemax={widthResize.maxWidth}
                  aria-valuenow={widthResize.width}
                  tabIndex={0}
                  title="Drag to resize width (double-click to reset)"
                  onPointerDown={widthResize.startResize}
                  onKeyDown={widthResize.handleKeyDown}
                  onDoubleClick={widthResize.resetWidth}
                  className="hidden sm:flex group absolute top-0 left-0 h-full w-2.5 z-30 cursor-col-resize items-center justify-center focus:outline-none"
                >
                  <div
                    className={cn(
                      'h-12 w-1 rounded-full bg-border group-hover:bg-primary/70 transition-colors flex items-center justify-center',
                      widthResize.isResizing && 'bg-primary'
                    )}
                  >
                    <GripVertical className="h-3 w-3 text-muted-foreground opacity-0 group-hover:opacity-100" />
                  </div>
                </div>

                {/* Top-Edge Vertical Resize Handle */}
                <div
                  role="separator"
                  aria-orientation="horizontal"
                  aria-label="Resize AI assistant height"
                  title="Drag top edge to resize height (double-click to reset)"
                  onPointerDown={startHeightResize}
                  onDoubleClick={() => setHeight(PANEL_SIZE_PRESETS.aiAssistant.defaultHeight)}
                  className="hidden sm:block absolute top-0 left-3 right-3 h-2 z-30 cursor-row-resize hover:bg-primary/20 transition-colors"
                />
              </>
            )}

            {isMinimized ? (
              // Minimized Header
              <div className="h-full flex items-center justify-between px-4">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-full bg-gradient-to-r from-blue-600 to-purple-600">
                    <Bot className="h-4 w-4 text-white" />
                  </div>
                  <span className="font-semibold text-sm">AI Assistant</span>
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleMinimize}
                    aria-label="Expand AI assistant"
                    className="h-8 w-8 p-0"
                  >
                    <Maximize2 className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleToggle}
                    aria-label="Close AI assistant"
                    className="h-8 w-8 p-0"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ) : (
              // Full Chat Interface
              <>
                {/* Header */}
                <div className="absolute top-0 left-0 right-0 bg-background border-b px-4 py-2 flex items-center justify-between z-10">
                  <div className="flex items-center gap-2">
                    <div className="p-1.5 rounded-full bg-gradient-to-r from-blue-600 to-purple-600">
                      <Bot className="h-4 w-4 text-white" />
                    </div>
                    <div>
                      <span className="font-semibold text-sm">AI Assistant</span>
                      <div className="flex items-center gap-1">
                        <div className="h-2 w-2 bg-green-500 rounded-full" />
                        <span className="text-xs text-muted-foreground">Online</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={handleMinimize}
                      aria-label="Minimize AI assistant"
                      className="h-8 w-8 p-0"
                    >
                      <Minimize2 className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={handleToggle}
                      aria-label="Close AI assistant"
                      className="h-8 w-8 p-0"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                </div>

                {/* Chat Content */}
                <CardContent className="h-full pt-16 pb-2 px-2">
                  <div className="h-full">
                    <ClimateChat agent={agent} />
                  </div>
                </CardContent>
              </>
            )}
          </Card>
        </div>
      )}
    </>
  );
}
