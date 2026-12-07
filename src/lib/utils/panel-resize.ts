/**
 * Pure sizing & clamping helpers for resizable sidebars and floating panels.
 * Keeps drag-resize and keyboard-resize math deterministic and unit-testable.
 */

export type ResizeEdge = 'right' | 'left';

export interface PanelSizeBounds {
  defaultWidth: number;
  minWidth: number;
  maxWidth: number;
  viewportRatioCap?: number;
}

export const PANEL_SIZE_PRESETS = {
  mapSidebar: {
    storageKey: 'isi.panel.mapSidebarWidth',
    defaultWidth: 320,
    minWidth: 260,
    maxWidth: 520,
    viewportRatioCap: 0.48,
  },
  climatePopup: {
    storageKey: 'isi.panel.climatePopupWidth',
    defaultWidth: 500,
    minWidth: 340,
    maxWidth: 760,
    viewportRatioCap: 0.85,
  },
  locationPanel: {
    storageKey: 'isi.panel.locationPanelWidth',
    defaultWidth: 340,
    minWidth: 280,
    maxWidth: 560,
    viewportRatioCap: 0.8,
  },
  aiAssistant: {
    storageKey: 'isi.panel.aiAssistantSize',
    defaultWidth: 400,
    minWidth: 320,
    maxWidth: 680,
    defaultHeight: 600,
    minHeight: 400,
    maxHeight: 820,
    viewportRatioCap: 0.9,
  },
} as const;

export function clampPanelSize(
  requested: number,
  min: number,
  max: number,
  viewportLimit?: number
): number {
  if (!Number.isFinite(requested)) return min;
  const effectiveMax =
    typeof viewportLimit === 'number' && Number.isFinite(viewportLimit) && viewportLimit > 0
      ? Math.max(min, Math.min(max, Math.floor(viewportLimit)))
      : max;
  return Math.round(Math.min(effectiveMax, Math.max(min, requested)));
}

/**
 * Compute updated panel width from horizontal pointer movement.
 * - `edge === 'right'`: panel is anchored on the left; dragging right increases width.
 * - `edge === 'left'`: panel is anchored on the right; dragging left increases width.
 */
export function computeResizedWidth(
  startWidth: number,
  deltaX: number,
  edge: ResizeEdge,
  bounds: PanelSizeBounds,
  viewportWidth?: number
): number {
  const signedDelta = edge === 'right' ? deltaX : -deltaX;
  const viewportLimit =
    viewportWidth && bounds.viewportRatioCap
      ? viewportWidth * bounds.viewportRatioCap
      : undefined;
  return clampPanelSize(
    startWidth + signedDelta,
    bounds.minWidth,
    bounds.maxWidth,
    viewportLimit
  );
}

/**
 * Compute updated floating panel height when dragging from its top edge upward.
 */
export function computeResizedHeight(
  startHeight: number,
  deltaY: number,
  minHeight: number,
  maxHeight: number,
  viewportHeight?: number
): number {
  // Dragging upward (negative deltaY) expands a bottom-anchored panel
  const viewportLimit = viewportHeight ? viewportHeight - 80 : undefined;
  return clampPanelSize(startHeight - deltaY, minHeight, maxHeight, viewportLimit);
}
