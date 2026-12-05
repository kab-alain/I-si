# Phase 5: GIS Visualization, Analytical Dashboards, Environmental Reporting, and Grounded AI Chat

**Branch**: `feature/phase-5-gis-dashboards-reporting` (branched from Phase 4 commit `2b8884c`)  
**Scope**: FR07 (GIS Visualization), FR09 (Dashboards & Environmental Reporting), FR10 (Decision Support & Grounded AI Explanation), Questionnaire Responses Q4, Q7, Q9, Q10, and Chapter 3 Proposed System Diagrams.

---

## 1. Executive Summary

Phase 5 upgrades the platform's GIS mapping interface (`/map`), Climate Insights analytical dashboard (`/insights`), analytical report exports (`CSV`, printable `PDF/HTML`, structured `JSON`), and grounded AI Chat assistant while preserving the existing ISI App visual identity and working map/dashboard capabilities.

Across every analytical surface, the application now explicitly separates **five distinct information categories**:

| # | Analytical Category | Where Displayed | Primary Data Sources & Methods | Temporal & Horizon Labeling |
|---|---|---|---|---|
| **1** | **Historical environmental observations** | Insights Overview/Detailed charts, Multi-Year Historical Mode, Extreme Weather Exceedances tab | NASA POWER daily (`0.5° × 0.625°`), Open-Meteo Historical Archive (ERA5/IFS) | Selected lookback (`7d`–`90d` or `1y`–`10y`) |
| **2** | **Current environmental conditions** | Map NASA GIBS & configured Sentinel Hub WMTS layers, Map/Insights Terrain & Optical Spectral panels | NASA GIBS (AIRS, MODIS, SMAP, VIIRS), Sentinel-2 L2A (`10–20 m`), Copernicus DEM GLO-90 (`~90 m`) | Explicit scene/composite latency (2–10 days) or static DEM |
| **3** | **Current climate risk assessments** | `CurrentAssessmentCard` (`analysisType: assessment`), Map popup `Current` tab, Report Section 1 | `ISI-hazard-screen-v1` (provisional 7d flood & 30d drought screens vs 1991–2020 climatology) | Observed window (`from`–`asOf`), lag days, analysis date |
| **4** | **Future climate risk predictions** | `FuturePredictionsCard` (`analysisType: prediction`), Map popup `Future` tab, `RiskComparisonCard`, Report Sections 2–3 | `ISI-flood-predict-7d-v1` (7-day horizon) & `ISI-drought-predict-30d-v1` (30-day + 60-day cumulative trajectory) | Generation timestamp (UTC), distinct target date window & horizon per hazard |
| **5** | **Available environmental vulnerability information** | Map REMA 2018 Vulnerability/Exposure choropleths, hover tooltips, `CurrentAssessmentCard`, `RiskComparisonCard`, Insights 5-province table, Report REMA 2018 callout | REMA (2018) *Assessment of Climate Change Vulnerability in Rwanda*, Table 3.12 + geoBoundaries RWA ADM2 (2012, CC BY 4.0) | Explicitly dated `2018` district-level baseline — never combined into physical hazard scores |

---

## 2. GIS Visualization Improvements (`/map`)

### 2.1 Administrative Boundaries & REMA 2018 Historical Choropleths
- Added authenticated read-only endpoint `GET /api/boundaries/districts` (`src/app/api/boundaries/districts/route.ts`) serving Rwanda's 30 ADM2 polygons from `data/rwanda-districts.json` enriched with `province`, `rema2018_exposure`, and `rema2018_vulnerability` numeric properties for native Mapbox GL expressions, together with full CC BY 4.0 and REMA (2018) Table 3.12 metadata.
- Added shared catalog `src/lib/data/rwanda-districts.ts` listing all 30 Rwanda ADM2 districts across all 5 provinces (`Kigali City`: 3, `Northern Province`: 5, `Southern Province`: 8, `Eastern Province`: 7, `Western Province`: 7) with verified interior coordinates (`@turf/boolean-point-in-polygon` checked against `data/rwanda-districts.json`), polygon bounding boxes, common town aliases, and exact Table 3.12 indices.
- `rwanda-adm2-boundaries` is enabled by default on `/map`, rendering district outlines, district labels, hover tooltips (showing District, Province, and dated REMA 2018 baseline indices), and blue outline highlighting for the selected district.
- Added mutually exclusive `rema-2018-vulnerability` (0.444–0.566 amber-to-rust ramp) and `rema-2018-exposure` (0.311–0.452 sky-to-navy ramp) choropleth layers so analysts can inspect historical district vulnerability visually without conflating it with live weather or future risk.

### 2.2 Geographical Filtering & Accurate Layer Registry
- Added a **Geographical Filter** card in `LayerControls` (Province selector, District ADM2 selector, and Reset View button) that filters visible ADM2 polygons by province, flies the map to the chosen district's bounding box, places the marker on its verified interior coordinate, and loads its current assessment, future predictions, and comparison panels.
- Consolidated all map layer definitions, resolutions, units, temporal coverages, limitations, and legend color ramps into a single source of truth (`src/lib/data/map-layers.ts`):
  - **Removed invalid coastal layer**: Removed `nasa-flood-risk` (`LECZ_Urban_Rural_Extents_Below_10m`), which depicts coastal zones below 10 m elevation and is scientifically inapplicable to landlocked highland Rwanda (~950–4,507 m).
  - **Eliminated phantom toggles**: Wired all four Sentinel Hub WMTS tile methods (`ndvi`, `moisture-index`, `ndwi`, `false-color`) in `map-container.tsx` and disabled any Sentinel Hub checkbox whose WMTS layer ID is unconfigured (`WMTS unconfigured` badge).
  - **Corrected NASA GIBS labels & legends**: Relabelled `nasa-rainfall-anomaly` (`AIRS_Precipitation_Day`) accurately as *AIRS Daily Precipitation* (`mm/day`, ~25 km, ~3-day latency) instead of an inaccurate drought anomaly percentage legend, and relabelled `nasa-viirs-flood` (`MODIS_Water_Mask`) accurately as *MODIS Static Surface Water Mask* (permanent surface water reference, not active flood inundation).

### 2.3 Separate Current vs Future Risk Examination on the Map
- Created `src/lib/data/risk-comparison.ts` and `src/components/risk-comparison-card.tsx` to compare current observed screens (`ISI-hazard-screen-v1`) against experimental future predictions (`7-day flood` and `30-day drought` + `60-day cumulative trajectory`) side-by-side.
- Computes signed percentage-point deltas (`increasing` ≥ +5 pts, `decreasing` ≤ −5 pts, `stable` within ±5 pts) and strictly returns `unavailable` (`delta: null`) whenever either score is missing/stale.
- Added a dedicated **Compare** tab and **Analytical Report** export button directly inside `ClimateRiskPopup`, and included `RiskComparisonCard` in the sidebar **Analysis** tab (`RiskSummary`).

---

## 3. Insights Dashboard Enhancements (`/insights`)

- **Province & 30-District Geographical Filter**: Replaced the hardcoded Kigali coordinate across `/insights` with an interactive Province + District filter driven by `RWANDA_DISTRICTS`. Selecting any of Rwanda's 30 districts dynamically updates:
  - Historical observation hooks (`useHistoricalTemperature`, `useHistoricalPrecipitation`, `useClimateStatistics`, `useHumidityData`, `useWindData`, `useSolarRadiationData`)
  - `CurrentAssessmentCard` (`analysisType: assessment`) and `FuturePredictionsCard` (`analysisType: prediction`)
  - `RiskComparisonCard` (side-by-side Current vs Future Risk Change)
  - `SatelliteAnalytics` (Sentinel-2 L2A optical indicators), `ExtremeWeatherEvents` (Open-Meteo Archive threshold exceedances), and `HistoricalMode` (multi-year flood/drought archive)
  - `InsightsAIHelper` prompts and Zustand location context for AI Chat
  - Both Time-Series JSON and Analytical Report exports (`PDF/HTML`, `CSV`, `JSON`).
- **Five-Province Benchmark Comparison**: Expanded `useMultiLocationComparison` from 3 cities to 5 provincial benchmark districts (`Nyarugenge`, `Huye`, `Rubavu`, `Musanze`, `Nyagatare`), displaying NASA POWER 7-day average temperature and Copernicus DEM elevation alongside clearly separated REMA 2018 Table 3.12 exposure and vulnerability columns.
- **Five-Category Distinction Key**: Added a top-level analytical category badge bar and per-section provenance headers displaying analysis dates, observation windows, target horizons, sources, and spatial resolutions.

---

## 4. Analytical Environmental Reporting (`src/lib/reports/export-report.ts`)

Upgraded `buildReportCSV`, `buildReportHTML` (printable PDF/HTML), and added `buildReportJSON` plus hazard scope filtering (`combined`, `flood`, `drought`) in `DownloadReportIconButton` and `DownloadReportButton`:

1. **Selected Region & Administrative Metadata**: District, Province, WGS84 coordinates, and geoBoundaries ADM2 attribution.
2. **Hazard Scope & Analytical Periods**: Observed window + analysis date; distinct 7-day flood target window & horizon; distinct 30-day drought target window & horizon (+ 60-day cumulative window).
3. **Section 1 — Current Environmental Hazard Assessment (`analysisType: assessment`)**: Provisional flood & drought screens, `ISI-hazard-screen-v1` methodology, observed rainfall/temperature inputs, completeness, and missing-input transparency.
4. **Section 2 — Experimental Future Risk Predictions (`analysisType: prediction`)**: Separate 7-day flood (`ISI-flood-predict-7d-v1`) and 30-day drought (`ISI-drought-predict-30d-v1`) scores, classifications, methodology equations, and chronological held-out evaluation summaries.
5. **Section 3 — Current Assessment vs Future Risk Change Comparison**: Side-by-side signed change table with explicit horizon separation.
6. **Section 4 — Contributing Environmental Factors**: Itemized observed, terrain, spectral, and forecast predictors with roles and providers.
7. **Section 5 — Data Sources & Spatial Resolutions**: Tabular provenance across NASA POWER, Open-Meteo Elevation/NWP/GloFAS/SEAS5, Sentinel Hub L2A, and REMA 2018 / geoBoundaries.
8. **Separate Historical Vulnerability Context (REMA 2018 Table 3.12)** and **Methodology Limitations & Institutional Disclaimer**.
9. **Security**: Preserves CSV formula-injection neutralization (`'=` prefixing) and HTML escaping (`escapeHtml`) across all dynamic fields.

---

## 5. AI Chat Grounding & Anti-Fabrication Hardening

- **30-District Location Resolution (`src/lib/context/location-resolver.ts` & `src/lib/ai/tools.ts`)**: `resolveLocation` and `resolveLocationQuery` now resolve all 30 Rwanda ADM2 districts (and major town aliases such as Kigali, Butare, Gisenyi, Ruhengeri, Cyangugu, Kibuye, Byumba, Gitarama, Nyamata, Gikongoro, Kibungo) directly to verified interior coordinates inside `data/rwanda-districts.json`.
- **System Prompt & Guardrails (`src/lib/ai/config.ts`, `src/lib/context/prompt-builder.ts`)**:
  - Enforces strict separation of all five analytical categories in every response.
  - Harmonized the Insights prompt block so client-supplied UI summaries are explicitly marked as *unverified display snapshots* requiring live tool calls (`assessFloodRisk`, `getDroughtRisk`, `predictFloodRisk`, `predictDroughtRisk`) before citing formal risk scores, predictions, or contributing factors.
  - Prohibits fabricating environmental measurements, future predictions, confidence percentages, event probabilities, or official warnings/evacuation directives, and attributes official forecasts to Meteo Rwanda.
- **Context Forwarding (`src/components/climate-chat.tsx`, `src/components/insights-ai-helper.tsx`, `src/app/api/chat/route.ts`)**: Selected Insights district coordinates and name now flow cleanly into `/api/chat`, and `ClimateChat` displays an inline grounding & non-official-forecast notice.

---

## 6. Verification Evidence & Screenshots

### 6.1 Automated Checks (Zero-Network & Production Build)
| Check | Command | Result |
|---|---|---|
| TypeScript | `npx tsc --noEmit --incremental false` | **Passed** (0 errors) |
| ESLint | `npm run lint` | **Passed** (0 errors, **0 warnings** — cleared all 8 pre-existing warnings) |
| Phase 5 Suite | `node --test tests/phase5-gis-dashboards-reporting.mjs` | **5/5 passed** (30/30 ADM2 polygons verified inside own boundaries, layer registry, current-vs-future comparison, CSV/HTML/JSON reports + XSS/formula neutralization, 30-district resolver + prompt guardrails) |
| Phase 4 Suite | `node --test tests/phase4-predictive-analysis.mjs` | **6/6 passed** (no regressions) |
| Phase 3 Suite | `node --test tests/phase3-environmental-assessment.mjs` | **14/14 passed** (no regressions) |
| Phase 2 Suite | `node tests/phase2-apps-script.mjs` | **Passed** |
| Production Build | `npm run build` (loopback `DATABASE_URL`) | **Passed** — 40/40 routes compiled and generated cleanly (including `/api/boundaries/districts`) |

*Geographical accuracy note*: During automated testing across all 30 polygons in `data/rwanda-districts.json`, `turf.pointOnFeature` initially placed Gatsibo's representative point (`-1.6666, 30.4966`) on the shared simplified border with Kayonza; replacing it with Gatsibo's verified center of mass (`-1.6190, 30.4454`) brought polygon self-matching to **30/30 (100%)**.

### 6.2 Rendered Screenshot Evidence (`docs/screenshots/phase-5/`)
Captured against the production Next.js build (`next start`) and rendered printable report HTML using headless Chrome (`--headless=new`):
- `docs/screenshots/phase-5/analytical-report-desktop.png` (`1280×1750`): Visually verified full printable Analytical Climate Risk Report for Huye District (Southern Province), showing all 5 numbered sections, distinct Assessment vs 7d/30d Prediction cards, Current vs Future Comparison table, Contributing Factors table, Data Sources & Resolutions table, amber REMA 2018 Vulnerability Baseline callout, and Methodology Limitations.
- `docs/screenshots/phase-5/home-desktop.png` (`1440×900`) & `home-mobile.png`: Verified homepage layout, REMA case-study framing, and navigation bar.
- `docs/screenshots/phase-5/references-desktop.png` (`1440×900`): Verified updated References page with active providers, screening/predictive methods, and attribution links.
- `docs/screenshots/phase-5/map-gate-desktop.png` (`1440×900`) & `insights-gate-mobile.png`: Verified Phase 2 `AuthGuard` protection on `/map` and `/insights` when unauthenticated. *Honest environment note*: Full interactive Mapbox WebGL canvas rendering and authenticated `/insights` chart screenshots require an authenticated PostgreSQL session and a valid `NEXT_PUBLIC_MAPBOX_TOKEN`; Windows headless Chrome also enforces a minimum desktop window width (~500 px) when passed narrow mobile widths.

---

## 7. Modified & Added Files Inventory

### Added Files
- `src/lib/data/rwanda-districts.ts` — 30-district ADM2 catalog (5 provinces, verified interior points, bboxes, aliases, REMA 2018 Table 3.12 values)
- `src/app/api/boundaries/districts/route.ts` — Authenticated GeoJSON API for Rwanda ADM2 polygons + REMA 2018 attributes
- `src/lib/data/map-layers.ts` — Categorized GIS layer registry & accurate legend metadata
- `src/lib/data/risk-comparison.ts` — Pure Current Assessment vs Future Prediction comparison helper
- `src/components/risk-comparison-card.tsx` — Side-by-side Current vs Future Risk Change UI component
- `tests/phase5-gis-dashboards-reporting.mjs` — Zero-network Phase 5 test suite (5 test groups)
- `docs/phase-5-gis-dashboards-reporting.md` — This Phase 5 report
- `docs/screenshots/phase-5/*.png` — Headless Chrome verification screenshots

### Modified Files
- `src/app/(routes)/map/page.tsx` — Default ADM2 boundaries layer, province/district geographical filter state & reset
- `src/app/(routes)/map/components/map-container.tsx` — ADM2 GeoJSON outlines/labels/selection highlight, REMA 2018 vulnerability/exposure choropleths, hover baseline tooltip, configured Sentinel Hub WMTS rendering, removal of coastal LECZ layer
- `src/app/(routes)/map/components/layer-controls.tsx` — Province/District filter UI, categorized GIS layers, disabled unconfigured Sentinel Hub badges, mutually exclusive choropleths
- `src/app/(routes)/map/components/map-legend.tsx` — Provenance-rich legend driven by `map-layers.ts`
- `src/app/(routes)/map/components/layer-legend.tsx` — Accurate GIBS legend titles and fallback colorbars (0 ESLint warnings)
- `src/app/(routes)/map/components/risk-summary.tsx` — Added `RiskComparisonCard`
- `src/components/ClimateRiskPopup.tsx` — Added `Compare` tab (`RiskComparisonCard`), province display, and `Analytical Report` export button
- `src/components/current-assessment-card.tsx` — Enriched `assessmentReport` with region, province, data sources, resolutions, contributing factors, current-vs-future comparison, REMA 2018 context, and limitations; added `analysisType: assessment` badge
- `src/components/future-predictions-card.tsx` — Added `equation`, `evaluationSummary`, and `cumulative60dWindow` to `predictionReportSection`
- `src/lib/reports/export-report.ts` — Full analytical report builders (`buildReportCSV`, `buildReportHTML`, `buildReportJSON`, `exportReportJSON`) with `hazardScope` filtering (`combined`, `flood`, `drought`)
- `src/components/download-report-button.tsx` — Added JSON export and hazard scope selector (`combined` / `flood` / `drought`)
- `src/hooks/use-historical-climate-data.ts` — Parameterized all hooks by `(days, lat, lon)` and expanded multi-location comparison to all 5 Rwanda provinces with separate REMA 2018 columns
- `src/app/(routes)/insights/page.tsx` — Added Province & 30-District geographical filter, 5-category key, `RiskComparisonCard`, dynamic district wiring across all tabs, and cleared pre-existing ESLint warnings
- `src/app/(routes)/insights/components/satellite-analytics.tsx` — Parameterized by `(lat, lon, locationName)` with category badge
- `src/app/(routes)/insights/components/extreme-weather-events.tsx` — Parameterized by `(lat, lon, locationName)` with category badge
- `src/lib/context/types.ts` — Added `'district'` type and `province` field to `LocationResolutionResult`
- `src/lib/context/location-resolver.ts` — Integrated all 30 Rwanda ADM2 districts with verified interior coordinates
- `src/lib/ai/config.ts` — Strengthened 5-category distinction and anti-fabrication system prompt rules
- `src/lib/context/prompt-builder.ts` — Harmonized unverified client snapshot guidance and tool-first grounding rules
- `src/lib/ai/tools.ts` — Updated `resolveLocationQuery` for all 30 Rwanda districts + province output
- `src/components/insights-ai-helper.tsx` — District-aware grounded quick prompts
- `src/components/climate-chat.tsx` — Forwarded Insights district coordinates/name and added inline grounding/disclaimer notice
- `src/app/api/chat/route.ts` — Forwarded resolved Insights district location/name into `getSystemPrompt`
- `src/app/(routes)/references/page.tsx` & `README.md` — Documented Phase 5 GIS layers, reporting, and grounded AI Chat

---

## 8. Implications for the Thesis (`REMAISIThesisUpdated.docx`)

1. **FR07 (GIS Visualization) & Q4/Q7**: Update Chapter 3 and Chapter 4 GIS sections and screenshots (Figures 12–14) to document the active Rwanda ADM2 district boundary overlay (geoBoundaries 2012, CC BY 4.0), mutually exclusive REMA (2018) Table 3.12 historical exposure and vulnerability choropleths, Province/District geographical filtering, and the removal of non-applicable coastal `<10 m` LECZ imagery and unconfigured Sentinel Hub placeholders.
2. **FR09 (Analytical Dashboards & Reporting) & Q9/Q10**: Update Chapter 4 dashboard/reporting figures (Figures 15–17) to reflect district-level filtering across all 30 Rwanda districts on `/insights`, the five-province comparison table, the side-by-side **Current Assessment vs Future Risk Change** view (distinguishing 7-day flood and 30-day drought horizons), and the multi-format analytical report (`PDF/HTML`, `CSV`, `JSON`) with hazard scope filtering, methodology equations, contributing factors, data sources/resolutions, separate REMA 2018 context, and explicit limitations.
3. **FR10 (Decision Support & Grounded AI Chat)**: Document that AI Chat now resolves all 30 Rwanda ADM2 districts to verified polygon interior points, explicitly distinguishes all five analytical categories, treats client-supplied UI snapshots as unverified context, and enforces strict anti-fabrication and non-official-warning guardrails aligned with REMA's non-operational academic case-study scope and Meteo Rwanda's forecasting mandate.
4. **Chapter 3 System Architecture & Data-Flow Diagrams**: Ensure architecture/sequence diagrams show the authenticated `/api/boundaries/districts` GeoJSON route, the separation between `analysisType: assessment` (`/api/assessments/current`) and `analysisType: prediction` (`/api/predictions`), and the separate treatment of historical REMA 2018 vulnerability baselines from physical hazard and future prediction pipelines.
