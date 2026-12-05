# Phase 3 implementation report: Environmental data integration and current hazard screening

**Climate Risk Prediction and Visualization Platform (ISI App)**
Rwanda Environment Management Authority (REMA) case study · 5 December 2026

Local branch `feature/phase-3-environmental-assessment` · Branched from Phase 2 commit `6349aba`

## Scope and architectural summary

Phase 3 replaces simulated, fallback-substituted, and mislabelled environmental measurements across active application paths with a shared, authenticated server-side current assessment pipeline (`/api/assessments/current` → `src/lib/server/location-assessment.ts`). Every active surface—the landing page screening card, interactive map popup, map summary/data panels, Insights dashboard, satellite panel, CSV/PDF report exporter, AI chat tools, notification alert evaluator and agricultural recommendation endpoint—was audited and aligned to the following rules:

1. **No simulated environmental data or silent fallbacks on active paths.** Missing, fill-value (`-999`), out-of-range, mislocated, malformed or stale (>10 days old) observations produce explicit `null` / `Unavailable` outcomes and enumerate missing inputs rather than defaulting to `0` or displaying "low risk".
2. **Physical hazard separated from administrative vulnerability.** Provisional meteorological hazard screening (`ISI-hazard-screen-v1`) is computed and rendered separately from historical district-level REMA (2018) Table 3.12 exposure and vulnerability indices.
3. **Honest unavailable states where observations or models are unsupported.** Standardized drought indices (SPI/SPEI/PDSI) are withheld rather than approximated from 12-day z-scores. The map popup preserves the **30-Day Outlook** tab UI and leaves `src/lib/data/climate-prediction-30d.ts` intact for Phase 4, while displaying an explicit Phase 4 unavailable status in the active interface instead of fabricated weekly forecasts and invented confidence scores.
4. **Institutional boundaries preserved.** ISI screening indices belong to the ISI academic research project, not REMA operational systems. Meteo Rwanda remains the sole authority for official meteorological forecasts and competent national institutions for disaster warnings.

## Data sources, access, resolutions and licensing

| Source | Role in Phase 3 | Native Resolution / Spatial Support | Temporal Coverage & Latency | Access & Licensing |
|---|---|---|---|---|
| **NASA POWER Daily & Climatology API** (`PRECTOTCORR`, `T2M`) | Current rainfall/temperature observations and 1991–2020 seasonal reference | `0.5° lat × 0.625° lon` (~55 × 69 km native MERRA-2 / GEOS-IT grid) | Local Solar Time (LST) days; near-real-time typically lags ~2–5 days (GEOS-IT bridging MERRA-2) | Public REST API, no key required (NASA open data) |
| **Open-Meteo Elevation API** (Copernicus DEM GLO-90) | Point elevation (m) and 5-point ±0.001° centred finite-difference slope/aspect | ~90 m (3 arc-second global DEM, 2021 Copernicus release) | Static elevation model | Public REST API; CC BY 4.0 (non-commercial) requiring Open-Meteo & Copernicus attribution |
| **Sentinel Hub Statistical API** (Sentinel-2 L2A) | Quality-screened AOI mean NDVI, NDWI (McFeeters), NDMI | `22 × 22` grid (~20 m spacing) over `0.004° × 0.004°` (~445 m) EPSG:4326 box | Latest passing scene in 30-day UTC `[from, to)` `P1D` window; cloud-limited | Server-side OAuth (`SENTINEL_CLIENT_ID`, `SENTINEL_CLIENT_SECRET`); returns `unconfigured` without credentials |
| **geoBoundaries gbOpen RWA ADM2 + REMA 2018 Table 3.12** (`data/rwanda-districts.json`) | Coordinate-to-district point-in-polygon matching and dated district baseline | 30 simplified ADM2 polygons (2012 boundary representation) | Static 2012 geometry + 2018 REMA household survey baseline | Open Data Rwanda via geoBoundaries (CC BY 4.0) + REMA (2018) Table 3.12 |
| **Open-Meteo Historical Archive & 16-Day Forecast** | Historical meteorological threshold exceedances (ERA5/IFS) and agro-weather screening (`et0_fao_evapotranspiration`, modelled `0–1 cm` soil moisture) | ~11–25 km reanalysis / NWP grid | Archive ~5-day lag; 16-day NWP forecast | Public REST API; CC BY 4.0 (non-commercial) |
| **Mapbox GL JS & NASA GIBS** | Basemap rendering and visual satellite tile layers | Tile zoom-dependent | Visual tile overlays | Public URL-restricted Mapbox token; NASA GIBS public WMTS |

**Non-active / disabled sources:**
- **OpenTopography** (`src/lib/api/opentopography.ts`): The placeholder GeoTIFF decoder (`parseGeoTIFF`) throws unavailable rather than generating random 5×5 grids. Point terrain in Phase 3 uses Open-Meteo Copernicus DEM GLO-90.
- **CHIRPS** (`0.05°` gridded rainfall): Documented as a candidate higher-resolution rainfall input for future phases; not active in Phase 3 current assessment.
- **Legacy random spectral generators** (`src/lib/api/satellite-data.ts`, `src/lib/data/flood-risk-index.ts`, `src/lib/data/drought-risk-index.ts`): Disabled / return `null` or throw unavailable.

**Verification of `data/rwanda-districts.json`:**
- Confirmed 30 unique Rwanda ADM2 polygons, all closed rings, bounding box `[-2.8401°, -1.0472°]` latitude and `[28.8618°, 30.8997°]` longitude.
- Embedded `attribution` preserves Open Data Rwanda, geoBoundaries gbOpen RWA ADM2, 2012 representation, CC BY 4.0, simplified polygons and REMA 2018 Table 3.12 provenance (matching live metadata from `https://www.geoboundaries.org/api/current/gbOpen/RWA/ADM2/`).
- Spot-checked Table 3.12 exposure and vulnerability transcriptions for Kigali City, Southern Province and Western Province districts against indexed REMA (2018) Table 3.12 text; all checked rows matched. Note: the legacy REMA direct PDF path (`rema.gov.rw/fileadmin/templates/Documents/rema_doc/Reports_Updated/2018%20...pdf`) returned HTTP 404 on 5 December 2026, so broken deep links were removed from the UI card while preserving the full bibliographic citation.

## Provisional equations, thresholds and assumptions

### 1. Provisional physical hazard screening (`ISI-hazard-screen-v1`)

Implemented in `src/lib/data/current-assessment.ts` (`PROVISIONAL_SCREEN_SPEC`):

- **Input validation**: Requires `geometry.type === 'Point'`, returned coordinate within `0.001°` of requested WGS84 `(lat, lon)` (NASA POWER rounds returned coordinates to 3 decimals, max `0.0005°` delta), `header.time_standard === 'LST'`, finite `header.fill_value` (`-999.0`), exact units (`PRECTOTCORR` in `mm/day`, `T2M` in `C`), physical bounds (`PRECTOTCORR ∈ [0, 2000]`, `T2M ∈ [-90, 60]`), and climatology range matching `January 1991 - December 2020`.
- **Freshness and window completeness**: Queries a 40-day lookback (`LOOKBACK_DAYS = 40`) to accommodate typical 2–5 day NASA POWER GEOS-IT NRT lag. If one parameter lags the other by 1–2 days at the trailing edge, the window anchors on the latest paired day; larger gaps remain anchored on the latest available day so missing rainfall is never hidden. If `asOf` is more than **10 days** older than `now` UTC midnight (`isStale = dataLagDays > 10`), **both** `flood` and `drought` are set to `null`.
- **Flood screen (`flood ∈ [0, 1] | null`)**:
  $$\text{flood} = 0.5 \cdot \operatorname{clamp}_{[0,1]}\!\left(\frac{\text{peak}_{7\text{d}}}{50\text{ mm/day}}\right) + 0.5 \cdot \operatorname{clamp}_{[0,1]}\!\left(\frac{R_{7\text{d}}}{100\text{ mm}}\right)$$
  Requires 7 consecutive valid daily `PRECTOTCORR` observations ending on `asOf` and `!isStale`; otherwise `null`. `50 mm/day` is a provisional heavy-rainfall benchmark and `100 mm / 7 days` is a provisional wet-spell benchmark with uncalibrated equal `0.5 / 0.5` weights.
- **Drought screen (`drought ∈ [0, 1] | null`)**:
  $$D_{30} = 1 - \frac{R_{30\text{d}}}{N_{30\text{d}}}, \qquad \Delta T_{30} = \bar{T}_{30\text{d}} - \bar{T}_{\text{clim},30\text{d}}$$
  $$\text{drought} = 0.8 \cdot \operatorname{clamp}_{[0,1]}(D_{30}) + 0.2 \cdot \operatorname{clamp}_{[0,1]}\!\left(\frac{\Delta T_{30}}{3\text{ }^\circ\text{C}}\right)$$
  Requires 30 consecutive paired valid `PRECTOTCORR` and `T2M` days ending on `asOf`, complete 1991–2020 monthly climatology with $N_{30\text{d}} > 0$, and `!isStale`; otherwise `null`.
- **Climatology scaling justification**: NASA POWER climatology publishes calendar-month daily averages (`JAN`–`DEC` in `mm/day` and `°C`), not day-of-year (DOY) normals. For each day $d_i$ in the 30-day window, $N_{30\text{d}} = \sum_{i=1}^{30} P_{\text{clim}}(\text{month}(d_i))$ and $\bar{T}_{\text{clim},30\text{d}} = \frac{1}{30}\sum_{i=1}^{30} T_{\text{clim}}(\text{month}(d_i))$. Day-weighting across calendar months blends smoothly over month boundaries (e.g., 28 November days + 2 December days), avoiding single-month step jumps, while remaining an approximation because intra-month seasonal gradients and skewed precipitation distributions are not modelled.

### 2. Point terrain context (`src/lib/data/terrain-context.ts`)

Queries Open-Meteo Elevation API (Copernicus DEM GLO-90, ~90 m) at 5 WGS84 points: `(lat, lon)`, `(lat ± 0.001°, lon)`, `(lat, lon ± 0.001°)`. Across Rwanda (`lat ≈ -2°`), the centred finite-difference baselines are $\Delta y \approx 221\text{ m}$ (`2 * 0.001 * 110574`) and $\Delta x \approx 222.5\text{ m}$ (`2 * 0.001 * 111320 * cos(lat)`), spanning ~2.4 DEM cells:

$$\frac{\partial z}{\partial x} = \frac{z_E - z_W}{\Delta x}, \qquad \frac{\partial z}{\partial y} = \frac{z_N - z_S}{\Delta y}, \qquad \text{slope} = \arctan\!\left(\sqrt{\left(\tfrac{\partial z}{\partial x}\right)^2 + \left(\tfrac{\partial z}{\partial y}\right)^2}\right) \cdot \frac{180}{\pi}$$

Downslope compass aspect is $(\operatorname{atan2}(-\partial z/\partial x, -\partial z/\partial y) \cdot 180/\pi + 360) \bmod 360$, returning `null` when flat ($\partial z/\partial x = \partial z/\partial y = 0$). Values outside `[0, 5000]` m or incomplete arrays return `null`.

### 3. Optical spectral context (`src/lib/server/spectral-context.ts`)

Requests Sentinel Hub Statistical API (`POST /api/v1/statistics`) on `sentinel-2-l2a` over `[lon − 0.002, lat − 0.002, lon + 0.002, lat + 0.002]` (`EPSG:4326`, ~445 m square) on a `22 × 22` grid (~20 m pixel spacing matching `B11` and `SCL`) with 30 whole daily UTC `P1D` intervals `[start, endExclusive)`. Evalscript V3 requests explicit `REFLECTANCE` units for `B03`, `B04`, `B08`, `B11` and `DN` for `SCL` and `dataMask`, requires non-negative reflectances (guarding against Sentinel-2 Baseline 04.00 negative BOA offsets), clear-sky `SCL ∈ {4, 5, 6}` (vegetation, bare/non-vegetated, water), and positive denominators:

$$\text{NDVI} = \frac{B08 - B04}{B08 + B04}, \qquad \text{NDWI} = \frac{B03 - B08}{B03 + B08}, \qquad \text{NDMI} = \frac{B08 - B11}{B08 + B11}$$

Response validation rejects non-OK status, interval errors, string `"NaN"`/`null` means, out-of-`[-1, 1]` means, band sample-count mismatches, and scenes with `< 50%` valid pixels (`noDataCount > sampleCount / 2`). Distinguishes `available`, `unconfigured`, `no_valid_observation` and `provider_error`.

## Active execution path audit and defects corrected

- **Home page (`src/components/ai-risk-predictor.tsx`)**: Previously fetched NASA POWER `T2M` up to *today*, averaged `-999` fill values without filtering, labelled Kamonyi (`-1.9403, 29.8739`) as Kigali, and displayed `"LOW RISK: Conditions are favorable"` whenever data failed. Replaced with `useLocationAnalytics(-1.9536, 30.0606)` (Nyarugenge / Kigali) with explicit sign-in / unavailable handling.
- **Recommendation severity mapping (`src/lib/recommendations/risk-recommendations.ts`)**: `normalizeRiskLevel('moderate')` previously fell through to `'low'`. Fixed to map `'moderate'` → `'medium'`.
- **Open-Meteo current alerts & email notifications (`src/lib/api/open-meteo.ts`, `src/lib/api/extreme-weather.ts`, `src/app/api/notifications/send/route.ts`)**: `getCurrentWeather` previously requested `soil_moisture_0_to_10cm` from the Forecast API and coerced missing values via `|| 0`, causing `soilMoisture < 0.3` to emit a spurious `"Drought Conditions (0.0%)"` alert on every call and email run. Fixed to preserve `null` for missing readings and only emit alerts from finite observations. Removed fabricated `returnPeriod`, `waterLevel`, `affectedArea: 100`, `heatIndex = maxTemp + 3`, and `confidence: 0.90`.
- **Standardized climate indices (`src/lib/api/climate-indices.ts`, `src/app/(routes)/insights/components/climate-indices-dashboard.tsx`)**: Replaced scientifically invalid 12-day daily z-scores masquerading as 12-month SPI/SPEI and `avgBalance / 10` masquerading as PDSI with an explicit unavailable notice.
- **Map popup (`src/components/ClimateRiskPopup.tsx`) & Agriculture (`src/lib/api/agriculture.ts`, `src/app/api/agriculture/recommendation/route.ts`)**: Disabled active display of unverified heuristic 30-day projections in Tab 2 while preserving the tab UI and `climate-prediction-30d.ts` for Phase 4; corrected `critically_dry` check, `dataSource` attribution (removing false NASA POWER claim), 8 s timeout, and added `providerAccess` session/rate-limit protection to `/api/agriculture/recommendation`.
- **Insights historical hooks (`src/hooks/use-historical-climate-data.ts`, `src/hooks/use-deep-historical-data.ts`, `src/hooks/use-landslide-risk.ts`, `src/app/(routes)/insights/page.tsx`)**: Fixed `-1.9403, 29.8739` (Kamonyi) mislabelled as Kigali; stopped returning `0°C`/`0 mm` when NASA POWER returns empty; stopped counting missing precipitation days as dry days or falling back to hardcoded `3 mm/day` / `0.5` soil moisture; fixed `useHumidityData`/`useWindData`/`useSolarRadiationData` filtering so genuine `0` readings are preserved.
- **AI Chat tools & prompt (`src/lib/ai/tools.ts`, `src/lib/context/prompt-builder.ts`, `src/lib/context/knowledge-base/data-sources.json`)**: Filtered `-999` fill values in `getTemperatureData`/`getRainfallData`, switched `getElevationData` from SRTM claims to `terrainContext` (Copernicus DEM GLO-90), returned full provenance and separate REMA 2018 context from `assessFloodRisk`/`getDroughtRisk`/`compareLocations`, removed prompt directives telling the LLM to guess/infer missing observations, and corrected knowledge-base resolutions and sources.

## Explicit limitations

1. **Unvalidated provisional screens**: `ISI-hazard-screen-v1` thresholds (`50 mm/day`, `100 mm/7d`, `+3 °C`) and weights (`0.5/0.5`, `0.8/0.2`) are provisional research screens, not calibrated probabilities or skill-verified predictors.
2. **Coarse meteorological grid**: NASA POWER's `0.5° × 0.625°` (~55 × 69 km) cell spans multiple Rwandan catchments and cannot resolve localized convective storms, valley flash floods, or hydraulic inundation extent.
3. **Near-real-time latency**: NASA POWER daily estimates lag 2–5 days behind real time; acute same-day storms will not appear immediately.
4. **Climatology approximation**: Day-weighted 1991–2020 monthly normals approximate 30-day seasonal expectations and do not model intra-month seasonal transitions or skewed rainfall distributions.
5. **Terrain and optical limits**: A 5-point ±0.001° derivative on a 90 m DEM provides local point context, not a catchment or engineering terrain survey. Sentinel-2 L2A indices depend on server OAuth credentials and cloud-free overpasses; land-cover maps and direct field soil-moisture probes are unavailable.
6. **Historical vulnerability lag**: REMA (2018) Table 3.12 reflects a 2018 district-level household survey and does not capture sub-district or post-2018 socioeconomic changes.
7. **External provider testing scope**: Live Sentinel Hub OAuth/Statistics execution requires configured production credentials and was tested via deterministic fixtures; Phase 2 PostgreSQL HTTP tests were not re-executed in this sandboxed check (Apps Script VM test and Phase 3 fixture suite were executed).

## Verification evidence

Environment: Windows · Node.js `v22.18.0` · Next.js `15.5.29` (Turbopack).

| Check | Scope | Observed Result |
|---|---|---|
| `npx tsc --noEmit --incremental false` | Full TypeScript type check | Passed (`exit 0`, 0 diagnostics). |
| `npm run lint` | ESLint across repository | Passed (`exit 0`, 0 errors, 8 pre-existing warnings—down from 10 in Phase 2). |
| `node --test tests/phase3-environmental-assessment.mjs` | 14 deterministic zero-network fixture tests: ordinary, extreme wet/dry, internal gaps, asymmetric lag, stale (>10d), fill-value (`-999`), out-of-range, mislocated, wrong units/standard, malformed, HTTP 503/timeout, terrain slope/aspect/flat, Sentinel Hub clear/cloudy/`"NaN"`/unconfigured/auth-fail/timeout, 30 ADM2 polygons + REMA 2018 attribution/values, `locationAssessment`, alert/recommendation/legacy regression guards | **14 / 14 passed** (`exit 0`, 793 ms). |
| `node tests/phase2-apps-script.mjs` | Phase 2 Apps Script regression check | Passed (`exit 0`). |
| `npm run build` | Next.js production compile, typecheck, lint & static prerender (`DATABASE_URL` loopback dummy) | Passed (`exit 0`, 38/38 routes built including `/api/assessments/current`). |
| Residual user data check | `data/alerts.json`, `data/audit-logs.json`, `data/subscriptions.json` | All three local files remain preserved on disk and untracked by Git. |

## Required thesis updates (`REMAISIThesisUpdated.docx`)

- **Chapter 3 (Data Integration & Architecture)**: Update elevation/terrain source from OpenTopography/SRTM 30 m to Open-Meteo Elevation API (Copernicus DEM GLO-90, ~90 m) with 5-point ±0.001° centred finite differences. State NASA POWER's native `0.5° × 0.625°` LST grid and 2–5 day latency accurately, and classify CHIRPS (`0.05°`) explicitly as a candidate future enhancement rather than an active Phase 3 source.
- **Chapter 3 (Methodology & Equations)**: Document the provisional `ISI-hazard-screen-v1` flood and drought equations, day-weighted 1991–2020 monthly climatology method, 10-day freshness cutoff, Sentinel-2 L2A SCL `[4, 5, 6]` `>=50%` valid-pixel screening, and strict separation of REMA (2018) Table 3.12 historical district baselines from current physical hazard.
- **Chapter 4 & 5 (Implementation, Testing & Limitations)**: Record that standardized SPI/SPEI/PDSI and 30-day forward predictions are currently withheld pending Phase 4 scientific forecast integration, cite the fixture verification suite (`tests/phase3-environmental-assessment.mjs`) separately from empirical model validation, and note the limitations above explicitly.

## Changed and added file inventory

### New files (Phase 3)
- `data/rwanda-districts.json`
- `docs/phase-3-environmental-assessment.md`
- `src/app/api/assessments/current/route.ts`
- `src/components/current-assessment-card.tsx`
- `src/lib/data/current-assessment.ts`
- `src/lib/data/terrain-context.ts`
- `src/lib/server/district-context.ts`
- `src/lib/server/location-assessment.ts`
- `src/lib/server/spectral-context.ts`
- `tests/phase3-environmental-assessment.mjs`

### Modified files (Phase 3)
- `README.md`
- `src/app/(routes)/insights/components/climate-indices-dashboard.tsx`
- `src/app/(routes)/insights/components/extreme-weather-events.tsx`
- `src/app/(routes)/insights/components/satellite-analytics.tsx`
- `src/app/(routes)/insights/page.tsx`
- `src/app/(routes)/map/components/location-data-panel.tsx`
- `src/app/(routes)/map/components/risk-summary.tsx`
- `src/app/(routes)/references/page.tsx`
- `src/app/api/agriculture/recommendation/route.ts`
- `src/components/ClimateRiskPopup.tsx`
- `src/components/ai-risk-predictor.tsx`
- `src/components/location-analytics-panel.tsx`
- `src/hooks/use-deep-historical-data.ts`
- `src/hooks/use-extreme-weather-events.ts`
- `src/hooks/use-historical-climate-data.ts`
- `src/hooks/use-landslide-risk.ts`
- `src/hooks/use-location-analytics.ts`
- `src/lib/ai/tools.ts`
- `src/lib/api/agriculture.ts`
- `src/lib/api/climate-indices.ts`
- `src/lib/api/extreme-weather.ts`
- `src/lib/api/open-meteo.ts`
- `src/lib/api/opentopography.ts`
- `src/lib/api/satellite-data.ts`
- `src/lib/api/srtm.ts`
- `src/lib/context/knowledge-base/data-sources.json`
- `src/lib/context/prompt-builder.ts`
- `src/lib/data/climate-prediction-30d.ts`
- `src/lib/data/drought-risk-index.ts`
- `src/lib/data/flood-risk-index.ts`
- `src/lib/recommendations/risk-recommendations.ts`
- `src/lib/reports/export-report.ts`
