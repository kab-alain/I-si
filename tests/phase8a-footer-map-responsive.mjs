import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import {
  clampPanelSize,
  computeResizedHeight,
  computeResizedWidth,
  PANEL_SIZE_PRESETS,
} from '../src/lib/utils/panel-resize.ts';

test('panel-resize: clamps widths, respects right/left drag direction, and caps by viewport ratio', () => {
  const sidebar = PANEL_SIZE_PRESETS.mapSidebar;

  // Left-anchored sidebar dragged right grows
  assert.equal(computeResizedWidth(320, 80, 'right', sidebar, 1440), 400);
  // Clamps to maxWidth
  assert.equal(computeResizedWidth(320, 400, 'right', sidebar, 1440), sidebar.maxWidth);
  // Clamps to minWidth
  assert.equal(computeResizedWidth(320, -200, 'right', sidebar, 1440), sidebar.minWidth);
  // Clamps by viewport ratio on narrower tablet (768 * 0.48 = 368px)
  assert.equal(computeResizedWidth(320, 300, 'right', sidebar, 768), 368);

  // Right-anchored popup dragged left (negative deltaX) grows
  const popup = PANEL_SIZE_PRESETS.climatePopup;
  assert.equal(computeResizedWidth(500, -100, 'left', popup, 1440), 600);
  assert.equal(computeResizedWidth(500, 300, 'left', popup, 1440), popup.minWidth);

  // Height resize dragging upward (negative deltaY) expands
  assert.equal(computeResizedHeight(600, -120, 400, 820, 1000), 720);
  assert.equal(computeResizedHeight(600, -500, 400, 820, 700), 620);

  // Non-finite input safely falls back to min
  assert.equal(clampPanelSize(Number.NaN, 260, 520), 260);
});

test('SiteFooter: mounted on home page only with REMA attribution & Meteo Rwanda disclaimer', () => {
  const homeSrc = readFileSync(resolve('src/app/page.tsx'), 'utf8');
  const layoutSrc = readFileSync(resolve('src/app/layout.tsx'), 'utf8');
  const footerSrc = readFileSync(resolve('src/components/site-footer.tsx'), 'utf8');

  assert.match(homeSrc, /<SiteFooter\s*\/>/, 'Home page must render SiteFooter');
  assert.doesNotMatch(layoutSrc, /SiteFooter/, 'Footer must remain home-page only');
  assert.match(footerSrc, /<footer/);
  assert.match(footerSrc, /Rwanda Environment Management Authority \(REMA\)/);
  assert.match(footerSrc, /Meteo Rwanda/);
  assert.match(footerSrc, /NASA POWER/);
  assert.match(footerSrc, /Open-Meteo/);
  assert.match(footerSrc, /geoBoundaries/);
  assert.match(footerSrc, /REMA \(2018\)/);
});

test('Map & Floating Layouts: resizable handles, collapsible sidebar, bottom sheet, and Mapbox scale/zoom/attribution controls', () => {
  const mapPageSrc = readFileSync(resolve('src/app/(routes)/map/page.tsx'), 'utf8');
  const mapContainerSrc = readFileSync(resolve('src/app/(routes)/map/components/map-container.tsx'), 'utf8');
  const popupSrc = readFileSync(resolve('src/components/ClimateRiskPopup.tsx'), 'utf8');
  const locPanelSrc = readFileSync(resolve('src/components/location-analytics-panel.tsx'), 'utf8');
  const aiSrc = readFileSync(resolve('src/components/global-ai-assistant.tsx'), 'utf8');
  const navSrc = readFileSync(resolve('src/components/navigation.tsx'), 'utf8');

  // Map sidebar collapse + resize + mobile bottom sheet
  assert.match(mapPageSrc, /useResizablePanel/);
  assert.match(mapPageSrc, /role="separator"/);
  assert.match(mapPageSrc, /desktopSidebarCollapsed/);
  assert.match(mapPageSrc, /mobileSheetState/);

  // Mapbox controls + ResizeObserver
  assert.match(mapContainerSrc, /NavigationControl/);
  assert.match(mapContainerSrc, /ScaleControl/);
  assert.match(mapContainerSrc, /FullscreenControl/);
  assert.match(mapContainerSrc, /AttributionControl/);
  assert.match(mapContainerSrc, /ResizeObserver/);
  assert.match(mapContainerSrc, /unit="metric"/);

  // Floating panels also resizable
  assert.match(popupSrc, /useResizablePanel/);
  assert.match(locPanelSrc, /useResizablePanel/);
  assert.match(aiSrc, /useResizablePanel/);
  assert.match(aiSrc, /computeResizedHeight/);

  // Nav non-wrapping logo & lg desktop breakpoint
  assert.match(navSrc, /whitespace-nowrap">I-si/);
  assert.match(navSrc, /hidden lg:flex items-center space-x-1/);
});
