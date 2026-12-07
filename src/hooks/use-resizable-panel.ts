'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  clampPanelSize,
  computeResizedWidth,
  type PanelSizeBounds,
  type ResizeEdge,
} from '@/lib/utils/panel-resize';

export interface UseResizablePanelOptions extends PanelSizeBounds {
  edge: ResizeEdge;
  storageKey?: string;
  keyboardStep?: number;
}

export function useResizablePanel({
  edge,
  storageKey,
  defaultWidth,
  minWidth,
  maxWidth,
  viewportRatioCap = 0.85,
  keyboardStep = 24,
}: UseResizablePanelOptions) {
  const [width, setWidth] = useState<number>(defaultWidth);
  const [isResizing, setIsResizing] = useState(false);
  const dragStartRef = useRef<{ x: number; startWidth: number } | null>(null);

  // Hydrate persisted width on mount without SSR mismatch
  useEffect(() => {
    if (!storageKey || typeof window === 'undefined') return;
    try {
      const saved = window.localStorage.getItem(storageKey);
      if (saved) {
        const parsed = Number(saved);
        if (Number.isFinite(parsed)) {
          setWidth(
            clampPanelSize(
              parsed,
              minWidth,
              maxWidth,
              window.innerWidth * viewportRatioCap
            )
          );
        }
      }
    } catch {
      // Ignore storage access restrictions
    }
  }, [storageKey, minWidth, maxWidth, viewportRatioCap]);

  // Keep width inside safe bounds if browser window shrinks
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onWindowResize = () => {
      setWidth((prev) =>
        clampPanelSize(prev, minWidth, maxWidth, window.innerWidth * viewportRatioCap)
      );
    };
    window.addEventListener('resize', onWindowResize);
    return () => window.removeEventListener('resize', onWindowResize);
  }, [minWidth, maxWidth, viewportRatioCap]);

  const persistWidth = useCallback(
    (next: number) => {
      if (!storageKey || typeof window === 'undefined') return;
      try {
        window.localStorage.setItem(storageKey, String(next));
      } catch {
        // Ignore storage write errors
      }
    },
    [storageKey]
  );

  const resetWidth = useCallback(() => {
    const vpLimit =
      typeof window !== 'undefined' ? window.innerWidth * viewportRatioCap : undefined;
    const clamped = clampPanelSize(defaultWidth, minWidth, maxWidth, vpLimit);
    setWidth(clamped);
    persistWidth(clamped);
  }, [defaultWidth, minWidth, maxWidth, viewportRatioCap, persistWidth]);

  const startResize = useCallback(
    (event: React.PointerEvent<HTMLElement>) => {
      event.preventDefault();
      dragStartRef.current = { x: event.clientX, startWidth: width };
      setIsResizing(true);

      const handlePointerMove = (moveEvent: PointerEvent) => {
        if (!dragStartRef.current) return;
        const deltaX = moveEvent.clientX - dragStartRef.current.x;
        const next = computeResizedWidth(
          dragStartRef.current.startWidth,
          deltaX,
          edge,
          { defaultWidth, minWidth, maxWidth, viewportRatioCap },
          window.innerWidth
        );
        setWidth(next);
      };

      const handlePointerUp = (upEvent: PointerEvent) => {
        if (dragStartRef.current) {
          const deltaX = upEvent.clientX - dragStartRef.current.x;
          const finalWidth = computeResizedWidth(
            dragStartRef.current.startWidth,
            deltaX,
            edge,
            { defaultWidth, minWidth, maxWidth, viewportRatioCap },
            window.innerWidth
          );
          setWidth(finalWidth);
          persistWidth(finalWidth);
        }
        dragStartRef.current = null;
        setIsResizing(false);
        window.removeEventListener('pointermove', handlePointerMove);
        window.removeEventListener('pointerup', handlePointerUp);
        window.removeEventListener('pointercancel', handlePointerUp);
      };

      window.addEventListener('pointermove', handlePointerMove);
      window.addEventListener('pointerup', handlePointerUp);
      window.addEventListener('pointercancel', handlePointerUp);
    },
    [width, edge, defaultWidth, minWidth, maxWidth, viewportRatioCap, persistWidth]
  );

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLElement>) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight' && event.key !== 'Home' && event.key !== 'End') {
        return;
      }
      event.preventDefault();
      const vpWidth = typeof window !== 'undefined' ? window.innerWidth : undefined;
      setWidth((prev) => {
        let next = prev;
        if (event.key === 'Home') {
          next = minWidth;
        } else if (event.key === 'End') {
          next = clampPanelSize(
            maxWidth,
            minWidth,
            maxWidth,
            vpWidth ? vpWidth * viewportRatioCap : undefined
          );
        } else {
          const deltaX = event.key === 'ArrowRight' ? keyboardStep : -keyboardStep;
          next = computeResizedWidth(
            prev,
            deltaX,
            edge,
            { defaultWidth, minWidth, maxWidth, viewportRatioCap },
            vpWidth
          );
        }
        persistWidth(next);
        return next;
      });
    },
    [edge, defaultWidth, minWidth, maxWidth, viewportRatioCap, keyboardStep, persistWidth]
  );

  return {
    width,
    isResizing,
    startResize,
    handleKeyDown,
    resetWidth,
    minWidth,
    maxWidth,
  };
}
