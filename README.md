# Climate Risk Prediction and Visualization Platform (ISI App)

ISI App is an academic Rwanda Environment Management Authority (REMA) case study supporting environmental monitoring, current physical hazard screening, GIS visualization, dashboards/reports and adaptation planning. ISI is not an official meteorological forecasting service or national disaster warning authority, and ISI screening models are not REMA operational systems.

See [Phase 2 implementation and security report](docs/phase-2-rema-alignment.md) for authentication and access controls, [Phase 3 environmental assessment report](docs/phase-3-environmental-assessment.md) for current environmental data integration, [Phase 4 predictive risk analysis report](docs/phase-4-predictive-risk-analysis.md) for the distinct 7-day flood and 30-day drought predictive workflows, [Phase 5 GIS, dashboards, reporting, and AI grounding report](docs/phase-5-gis-dashboards-reporting.md) for administrative map layers, district filtering, current-vs-future risk comparisons, analytical reports, and grounded AI Chat verification, and [Phase 6 notifications, roles, and database persistence report](docs/phase-6-notifications-roles-db.md) for PostgreSQL schema alignment, server-side RBAC, and the Analyst notification review & approval workflow.

## Video Demo

([Video Link](https://drive.google.com/drive/folders/1s9kWNpgV6TT5-AhVbj-o02ZuN0vgTGyM?usp=sharing))

## Core Capabilities & Analytical Status

- **Current Environmental Assessment (`/api/assessments/current`)**: Combines NASA POWER daily meteorological estimates and 1991–2020 monthly climatologies with Open-Meteo point elevation (Copernicus DEM GLO-90), Sentinel Hub Statistical API masked Sentinel-2 L2A indices (when configured and cloud-free), and Rwanda ADM2 district matching with historical REMA 2018 Table 3.12 baseline context.
- **Provisional Physical Hazard Screening (`ISI-hazard-screen-v1`)**: Computes unvalidated 0–1 rainfall-driven flood and meteorological drought screening scores strictly from complete, fresh observations (within 10 days). Missing, fill-value, malformed or stale inputs yield `null` (`Unavailable`) rather than fallback defaults or false low risk.
- **Distinct Experimental Future Predictions (`/api/predictions`, `analysisType: 'prediction'`)**: Separate hazard-specific workflows with chronologically evaluated skill:
  - **7-Day Flood Prediction (`ISI-flood-predict-7d-v1`)**: Combines Open-Meteo 7-day NWP precipitation forecasts, antecedent 7-day NASA POWER rainfall, and 1991–2020 climatology (plus contextual GloFAS v4 river discharge, Copernicus DEM GLO-90 terrain, and Sentinel-2 L2A indices). Held-out test (`2025-07`–`2026-11`, $n=2,490$ across 5 provinces): RMSE `0.1883`, `+30.0%` MSE skill vs climatology, `+40.8%` vs persistence.
  - **30-Day Drought Prediction (`ISI-drought-predict-30d-v1`)**: Predicts strictly-future 30-day meteorological drought (`Days +1..+30`) alongside a 60-day cumulative drought trajectory ending Day `+30`, using antecedent 30-day NASA POWER drought state, 7-day NWP rainfall deficit, thermal anomaly stress, and 1991–2020 seasonal rainfall (plus contextual Days +8..+15 NWP, ECMWF SEAS5 Days +17..+30 ensemble, and Sentinel-2 L2A). Held-out test (`2025-07`–`2026-10`, $n=2,405$): strictly-future 30d RMSE `0.2703` (`+14.6%` vs climatology, `+48.2%` vs persistence); cumulative 60d RMSE `0.1897` (`+53.6%` vs climatology, `+30.9%` vs persistence, F1 `0.703`).
- **Interactive GIS Visualization (`/map` & `/api/boundaries/districts`)**: Mapbox GL JS map featuring Rwanda's 30 ADM2 district boundaries (geoBoundaries 2012, CC BY 4.0), mutually exclusive REMA 2018 Table 3.12 historical exposure and vulnerability choropleth layers, Rwanda-applicable NASA GIBS satellite layers (with corrected AIRS daily precipitation and MODIS static water mask metadata/legends), configured Sentinel Hub WMTS layers, Province/District geographical filtering, hover baseline tooltips, and a docked panel comparing current assessments against experimental future predictions.
- **Geographical Insights Dashboard (`/insights`)**: Province and 30-district geographical filter driving historical NASA POWER observation charts, five-province benchmark comparison, current environmental assessment, 7-day flood and 30-day drought predictions, side-by-side Current vs Future Risk Change comparison, Sentinel-2 L2A satellite indicators, and Open-Meteo Archive threshold exceedances. Standardized SPI/SPEI/PDSI remain withheld until a 30-year monthly reference distribution pipeline is integrated.
- **Analytical Reporting & Grounded AI Chat**: Exportable printable PDF/HTML, CSV, and JSON analytical reports with hazard scope filtering (`combined`, `flood`, `drought`), region/province metadata, analytical windows/horizons, data sources & spatial resolutions, methodology equations, itemized contributing factors, separate REMA 2018 vulnerability baseline, and limitations. AI Chat resolves all 30 Rwanda districts and strictly enforces five-category separation and anti-fabrication guardrails.
- **Analyst-Reviewed Environmental Notifications & PostgreSQL Persistence (`/api/alerts`, `/api/notifications/send`, `/api/admin/config`)**: Assessments and predictions persist in PostgreSQL `environmental_analyses` (distinguished by `analysis_type` and `target_at`). Valid, fresh threshold exceedances queue as `pending_review` in `risk_alerts` and require authorized Analyst/Admin approval before public display or email delivery, with subscriber preference/radius/cadence checks, `dedupe_key` duplicate suppression, and `notification_deliveries` status tracking. Strict server-side RBAC enforces `Public`, `Analyst`, and `Admin` roles and blocks unauthorized privilege escalation.

## Active Data Sources & Resolutions

| Source | Role in Phase 3 | Native Resolution / Spatial Support | Access & Licensing |
|---|---|---|---|
| **NASA POWER** (`PRECTOTCORR`, `T2M`, daily + 1991–2020 climatology) | Current rainfall/temperature observations and day-weighted seasonal reference (LST days) | `0.5° lat × 0.625° lon` (~55 × 69 km, MERRA-2 / GEOS-IT); ~2–5 day NRT lag | Public API, no key required (NASA open data) |
| **Open-Meteo Elevation API** (Copernicus DEM GLO-90) | Point elevation (m) and 5-point ±0.001° (~222 m span) centred finite-difference slope/aspect | ~90 m (3 arc-second global DEM, 2021 release) | Public API (CC BY 4.0 non-commercial; Open-Meteo & Copernicus attribution) |
| **Sentinel Hub Statistical API** (Sentinel-2 L2A) | Quality-screened NDVI, NDWI (McFeeters), NDMI means on SCL classes `[4, 5, 6]` (≥50% valid pixels, 30-day lookback) | 22 × 22 grid (~20 m spacing) over `0.004° × 0.004°` (~445 m) EPSG:4326 box | Server-side OAuth (`SENTINEL_CLIENT_ID`, `SENTINEL_CLIENT_SECRET`); unavailable when unconfigured |
| **geoBoundaries gbOpen RWA ADM2 + REMA 2018 Table 3.12** | Coordinate-to-district matching and dated historical district exposure/vulnerability baseline | 30 simplified ADM2 polygons (2012 representation, `data/rwanda-districts.json`) | Open Data Rwanda / geoBoundaries (CC BY 4.0) + REMA (2018) Table 3.12 |
| **Open-Meteo Archive & 16-Day Forecast** | Historical threshold exceedances (ERA5/IFS) and agro-weather screening (`et0_fao_evapotranspiration`, modelled `0–1 cm` soil moisture) | ~11–25 km reanalysis / NWP grid | Public API (CC BY 4.0 non-commercial) |
| **Mapbox GL JS & NASA GIBS** | Basemap rendering and visual satellite tile overlays | Tile zoom-dependent | Public Mapbox token (`NEXT_PUBLIC_MAPBOX_TOKEN`); NASA GIBS public WMTS |

**Note on OpenTopography & CHIRPS**: OpenTopography GeoTIFF raster decoding (`src/lib/api/opentopography.ts`) is disabled and not used in the current assessment; point terrain uses Open-Meteo Copernicus DEM GLO-90 (~90 m). CHIRPS (0.05°) is a documented candidate rainfall dataset for later phases and is not active in Phase 3.

## Quick Start

### Prerequisites

- Node.js 22+ (for Next.js 15 and native TypeScript test execution)
- PostgreSQL 17+ (for authentication, sessions, rate limiting and audit logs)

### Installation

```bash
git clone <repository-url>
cd i-si
npm install
```

Configure `.env.local` with required server and public settings (see `docs/phase-2-rema-alignment.md` for full security configuration):

```bash
# Mapbox basemap (URL-restricted public token)
NEXT_PUBLIC_MAPBOX_TOKEN=your_mapbox_token_here

# PostgreSQL (server-only)
DATABASE_URL=postgresql://user:password@127.0.0.1:5432/isi_db

# Sentinel Hub OAuth (server-only, optional — spectral indices show unavailable if unset)
SENTINEL_CLIENT_ID=your_sentinel_client_id
SENTINEL_CLIENT_SECRET=your_sentinel_client_secret

# Optional email / scheduler credentials (server-only)
EMAIL_USER=
EMAIL_APP_PASSWORD=
CRON_SECRET=
```

### Development, Verification & Build

```bash
npm run dev
npm run lint
npx tsc --noEmit --incremental false
npm run build
node --test tests/phase3-environmental-assessment.mjs
node --test tests/phase4-predictive-analysis.mjs
node --test tests/phase5-gis-dashboards-reporting.mjs
node --test tests/phase6-notifications-roles-db.mjs
```

## Error & Missing-Data Handling

- **No silent fallbacks**: Missing, fill-value (`-999`), out-of-range, mislocated, malformed or stale (>10-day lag) provider responses produce explicit `null` / `Unavailable` results and list missing inputs.
- **Separate hazard and vulnerability**: Current physical hazard screens are always displayed separately from historical REMA 2018 district-level exposure and vulnerability baselines.
- **No invented confidence**: Uncalibrated confidence percentages, synthetic return periods, fabricated flood depths and random spectral generators are removed from active paths.

## License

This project is licensed under the MIT License. External datasets retain their respective upstream licenses and attribution requirements (NASA open data, Copernicus / Open-Meteo CC BY 4.0, Open Data Rwanda / geoBoundaries CC BY 4.0, REMA 2018).
