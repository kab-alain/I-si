# Final Implementation Verification Report & Academic Evidence Pack (Phase 7)

**Project**: Climate Risk Prediction and Visualization Platform (ISI App)  
**Institutional Case Study**: Rwanda Environment Management Authority (REMA)  
**Primary Blueprint**: `REMAISIThesisUpdated.docx`  
**Verification Date**: 5 December 2026  
**Branch**: `feature/phase-7-final-verification` (branched from Phase 6 commit `f9d11ba8a2f509c169d225c4b0226fb6c0240df7`; Phase 1 baseline `08198ddb3d10cc37e0543dbbdb80a4dbfad430be`)  
**Production Branch Status**: `main` (`08198ddb`) and production deployment (`https://i-sii.vercel.app/`) remain **untouched** pending explicit owner approval.

> **Institutional Scope Statement**: ISI App is an academic environmental monitoring, vulnerability research, and decision-support application aligned with REMA as its sole institutional case study. ISI screening and predictive models belong to the ISI academic research project, not REMA operational systems. ISI App is **not** an official meteorological forecasting service (**Meteo Rwanda**) or national disaster warning / emergency response authority.

---

## 1. Actual Project Structure and Technology Stack

### 1.1 Verified Runtime & Dependency Stack (`package.json`)
- **Runtime / Package Manager**: Node.js `v22.18.0`, npm `10.9.3`
- **Framework**: Next.js `15.5.29` (App Router + Turbopack build/dev), React `19.1.10`, React DOM `19.1.10`, TypeScript `5`
- **Styling & UI**: Tailwind CSS `4`, `@tailwindcss/postcss 4`, `tw-animate-css 1.4.0`, Radix UI primitives (Checkbox, Dialog, Icons, Label, Progress, Select, Slot, Switch, Tabs), `class-variance-authority 0.7.1`, `lucide-react 0.544.0`, `next-themes 0.4.6`, `framer-motion 12.23.22`, `react-hot-toast 2.6.0`
- **GIS & Geospatial**: Mapbox GL JS `3.15.0`, `react-map-gl 8.1.0`, `@turf/turf 7.2.0`
- **Data Visualization**: Recharts `3.2.1`, Chart.js `4.5.0`, `react-chartjs-2 5.3.0`
- **Data Fetching, State & Validation**: TanStack React Query `5.90.2`, Zustand `5.0.8`, Axios `1.12.2`, React Hook Form `7.64.0`, Zod `4.1.11`, `date-fns 4.1.0`
- **Database & Persistence**: PostgreSQL `17.6` (verified locally on Windows; `pg 8.11.5` connection pool with TLS certificate verification for remote hosts) + optional authenticated Google Apps Script (`google-apps-script/Code.gs`) subscription adapter fallback
- **Email & Notifications**: Nodemailer `10.6.3` (Gmail default or configurable `SMTP_HOST`/`SMTP_PORT`/`SMTP_SECURE`)
- **AI Decision Support**: Vercel AI SDK `ai 5.0.102`, `@ai-sdk/react 2.0.102`, `@ai-sdk/anthropic 2.0.0` (tool-grounded explanations)
- **Quality & Security Overrides**: ESLint `9` + `eslint-config-next 15.5.29`; security overrides `postcss 8.5.34` and `undici ^6.29.1` (`npm audit --omit=dev`: **0 vulnerabilities** on 5 December 2026)

### 1.2 Verified Repository Structure
```text
d:\I-si\
├── data/
│   ├── rwanda-districts.json       # 30 Rwanda ADM2 polygons (geoBoundaries 2012, CC BY 4.0) + REMA 2018 Table 3.12
│   └── sectors.geojson             # Sector office points (legacy reference dataset)
│   # Local gitignored runtime files preserved untouched: alerts.json, audit-logs.json, subscriptions.json
├── docs/
│   ├── phase-2-rema-alignment.md
│   ├── phase-3-environmental-assessment.md
│   ├── phase-4-predictive-risk-analysis.md
│   ├── phase-5-gis-dashboards-reporting.md
│   ├── phase-6-notifications-roles-db.md
│   ├── phase-7-final-verification-report.md
│   └── screenshots/
│       ├── phase-5/                # Printable analytical report & gate captures
│       └── phase-7/                # 12 verified Chrome & Edge desktop, mobile, and authenticated screenshots
├── google-apps-script/             # Authenticated POST-only Sheets subscription adapter (optional)
├── scripts/
│   ├── evaluate-phase4-predictions.mjs  # Reproducible zero-leakage chronological evaluation harness
│   ├── provision-admin.mjs              # Operator CLI for salted scrypt Admin provisioning
│   └── test-email-setup.ts              # SMTP diagnostics utility
├── src/
│   ├── app/
│   │   ├── page.tsx, layout.tsx, globals.css
│   │   ├── (routes)/               # /map, /insights, /admin, /ai-chat, /community, /references
│   │   ├── notifications/          # /notifications (+ /verify-success, /verify-failed, /unsubscribe-*)
│   │   └── api/                    # 25 server-side API route handlers (auth, admin, assessments, predictions,
│   │                               # boundaries, alerts, notifications, chat, agriculture, audit-logs, proxies)
│   ├── components/                 # Modular UI, charts, GIS popups, reports, review queue, Admin config, AuthGuard
│   ├── hooks/                      # React Query hooks for historical, current assessment, prediction & alert flows
│   └── lib/
│       ├── ai/                     # Grounded system prompt (`config.ts`) and live tool definitions (`tools.ts`)
│       ├── alerts/                 # `alert-engine.ts` & `notification-workflow.ts` (approval/freshness/delivery)
│       ├── api/                    # External data-source clients (Open-Meteo, Sentinel Hub, disabled fallbacks)
│       ├── auth/                   # `login.ts`, `password.ts`, `permissions.ts`, `session.ts`
│       ├── context/                # 30-district resolver, knowledge base, anti-fabrication prompt builder
│       ├── data/                   # `current-assessment.ts`, `terrain-context.ts`, `forecast-inputs.ts`,
│       │                           # `predictive-workflows.ts`, `prediction-evaluation-summary.json`,
│       │                           # `rwanda-districts.ts`, `map-layers.ts`, `risk-comparison.ts`
│       ├── db/                     # `postgres.ts`, `users-db.ts`, `analyses-db.ts`, `alerts-db.ts`,
│       │                           # `notifications-db.ts`, `settings-db.ts`, `audit-logs-db.ts`, `google-sheets-db.ts`
│       ├── email/                  # `mailer.ts`, `templates.ts` (indicative disclaimer + Meteo Rwanda attribution)
│       ├── reports/                # `export-report.ts` (PDF/HTML, CSV, JSON + formula/XSS sanitization)
│       └── server/                 # `location-assessment.ts`, `location-prediction.ts`, `spectral-context.ts`,
│                                   # `district-context.ts`, `provider-request.ts`, `sentinel-products.ts`
└── tests/                          # Phase 2–7 automated unit, security, RBAC, DB & E2E verification suites
```

---

## 2. Verified Frontend and Backend Architecture

The platform implements a three-tier **Next.js App Router** architecture preserving clean browser/server separation:

1. **Presentation Layer (Browser — React 19 + Next.js App Router)**
   - **Public / General Pages**: `/` (REMA case-study landing page, live Nyarugenge/Kigali current screening preview, platform overview, environmental data sources), `/references` (sources, licenses, screening/predictive methodologies, limitations), `/community` (environmental awareness resources), `/notifications` (analyst-approved public advisories feed + email preference management).
   - **Authenticated Analytical Pages**: `/map` (interactive GIS map with Rwanda ADM2 boundaries, REMA 2018 exposure/vulnerability choropleths, Province/District geographical filter, GIBS/configured Sentinel WMTS overlays, Current/Future/Compare tabs), `/insights` (Analyst/Admin 30-district dashboard with Historical Observations, Current Assessment, Future Predictions, Current-vs-Future Comparison, 5-Province Comparison, Multi-Year Historical Mode, Alert Review Queue, and Analytical Report export), `/ai-chat` (tool-grounded assistant), `/admin` (Admin-only user directory, role management, alert review queue, system thresholds & authorized data-source registry, audit logs).
   - **Five Distinct Information Categories Enforced Across UI, Reports & AI Chat**:
     1. *Historical environmental observations* (NASA POWER daily, Open-Meteo ERA5 archive)
     2. *Current environmental conditions* (Copernicus DEM GLO-90, Sentinel-2 L2A, NASA GIBS)
     3. *Current climate risk assessments* (`analysisType: 'assessment'`, `ISI-hazard-screen-v1`)
     4. *Future climate risk predictions* (`analysisType: 'prediction'`, 7d flood & 30d drought)
     5. *Available environmental vulnerability context* (dated REMA 2018 Table 3.12 district baseline — never blended into physical hazard scores)

2. **Application & Governance Layer (Next.js Server API Routes — 25 Endpoints)**
   - **Authentication & Sessions (`/api/auth/*`)**: `signup`, `login` (password → 5-min single-use 6-digit email OTP challenge), `otp/send`, `otp/verify`, `admin/login`, `session` (`GET`/`DELETE`). Sessions are 8-hour hashed tokens stored in PostgreSQL `auth_sessions` with `HttpOnly; SameSite=Lax; Secure` (production) cookies and origin validation (`wrongOrigin`).
   - **Server-Side RBAC & Administration (`/api/admin/*`, `/api/audit-logs`)**: `authorize(request, roles)` re-checks live DB role and approval status on every request. Exposes `/api/admin/users`, `/api/admin/config`, `/api/admin/stats`, and `/api/audit-logs` strictly to `admin`.
   - **Environmental Integration & Analytical Engines**:
     - `/api/assessments/current` → `locationAssessment()` → persists `analysis_type='assessment'` to `environmental_analyses`.
     - `/api/predictions` → `locationPrediction()` → persists separate 7d flood & 30d drought `analysis_type='prediction'` rows (with `target_at`) to `environmental_analyses`.
     - `/api/boundaries/districts` → authenticated GeoJSON FeatureCollection of all 30 Rwanda ADM2 polygons enriched with province and REMA 2018 Table 3.12 attributes.
     - `/api/proxy/{sentinel-hub,terrain,nasa-power,chirps,elevation}` + `/api/agriculture/recommendation` → session-protected, rate-limited, bounded server-side provider proxies keeping all credentials off the client.
   - **Notifications Governance (`/api/alerts`, `/api/notifications/{subscribe,verify,unsubscribe,send}`)**: Candidate alerts require valid, non-stale outputs exceeding Admin thresholds, enter `risk_alerts` as `pending_review`, require authorized Analyst/Admin `approve` before `publish` or `CRON_SECRET`-authenticated delivery, and log every recipient outcome in `notification_deliveries`.
   - **Grounded AI Chat (`/api/chat`)**: Authenticated streaming endpoint binding Anthropic tools directly to server-side `locationAssessment`, `locationPrediction`, and 30-district resolver with strict anti-fabrication prompts.

3. **Data & External Integration Layer**
   - **Relational Store**: PostgreSQL 17 (`users`, `auth_sessions`, `security_rate_limits`, `environmental_analyses`, `risk_alerts`, `subscriptions`, `notification_deliveries`, `system_settings`, `audit_logs`).
   - **External Providers**: NASA POWER, Open-Meteo (Elevation, Forecast, Archive, Previous Runs, GloFAS Flood, Seasonal SEAS5), Sentinel Hub Statistical/Process API (OAuth server-side), NASA GIBS WMTS, Mapbox GL JS, geoBoundaries/REMA 2018 static baseline.

---

## 3. Implemented Functional (`FR01`–`FR10`) and Non-Functional (`NFR11`–`NFR20`) Requirements

| ID | Thesis Requirement Summary | Status | Verified Implementation & Evidence |
|---|---|---|---|
| **FR01** | Account registration & management for Public, Analyst, and Admin; privileged roles assigned only by authorized Admins | **Verified (PASS)** | `POST /api/auth/signup` creates `public_user` (`approved`) and `analyst` (`pending`, org required), blocks `admin` (`403`). `scripts/provision-admin.mjs` provisions Admins via scrypt. `PATCH /api/admin/users` approves/rejects Analysts and toggles `public_user ↔ analyst` while blocking `admin` promotion (`403`). (`TC-01`, `TC-03`, `TC-04`, Phase 2 #15–17, Phase 6 #1) |
| **FR02** | Secure authentication and session management | **Verified (PASS)** | Scrypt salted passwords, 5-min single-use 6-digit email OTP bound to browser cookie + max 5 attempts, 8-hour hashed PostgreSQL `auth_sessions`, `HttpOnly; SameSite=Lax; Secure`, logout revocation, and automatic session revocation on role change. (`TC-02`, `TC-03`, `TC-15`, Phase 2 #18–24, #36–37) |
| **FR03** | Enforce RBAC for Public, Analyst, and Admin | **Verified (PASS)** | Server-enforced `authorize()` + `src/lib/auth/permissions.ts` across all routes (`401`/`403`) plus UI guards (`AuthGuard`). Admin-only `/api/admin/config`, `/api/admin/users`, `/api/admin/stats`, `/api/audit-logs`; Analyst/Admin alert review & `/insights`; Public approved-only advisories. (`TC-04`, `TC-05`, `TC-09`, Phase 6 #1, #4) |
| **FR04** | Integrate accessible environmental, meteorological, and geospatial datasets | **Verified (PASS)** | Live NASA POWER Daily & 1991–2020 Climatology, Open-Meteo Elevation (Copernicus DEM GLO-90), Open-Meteo Forecast/GloFAS/SEAS5/Archive, Sentinel Hub L2A Statistical API (OAuth-gated), 30 Rwanda ADM2 polygons + REMA 2018 Table 3.12. (`TC-06`, `TC-07`, `TC-08`, `TC-10`, Phase 3 #1–14) |
| **FR05** | Assess existing flood and drought hazard indicators and available vulnerability context | **Verified (PASS)** | `ISI-hazard-screen-v1` (`/api/assessments/current`) computes provisional flood (7d) and drought (30d vs 1991–2020 climatology) screens with explicit `null`/missing-input handling and strictly separate REMA 2018 Table 3.12 district baseline; persists `analysis_type='assessment'`. (`TC-07`, Phase 3 #1–14) |
| **FR06** | Estimate future flood and drought risks over defined, data-supported prediction horizons | **Verified (PASS)** | Distinct `ISI-flood-predict-7d-v1` (7-day horizon) and `ISI-drought-predict-30d-v1` (30-day strictly-future + 60-day cumulative trajectory) via `/api/predictions`, chronologically evaluated with zero leakage against Climatology & Persistence baselines; persists `analysis_type='prediction'` with `target_at`. (`TC-08`, Phase 4 #1–6) |
| **FR07** | Visualize current assessments and future predictions using interactive GIS maps | **Verified (PASS)** | `/map` renders 30 Rwanda ADM2 boundaries (default on), mutually exclusive REMA 2018 vulnerability/exposure choropleths, Province/District filter, corrected NASA GIBS & configured Sentinel WMTS layers, removed invalid coastal `<10m` LECZ, and separate Current / Future / Compare views. (`TC-06`, Phase 5 #1–3, `fig16-map-module.png`) |
| **FR08** | Indicative environmental risk notifications based on valid analytical outputs | **Verified (PASS)** | Zero `Math.random` alerts; valid non-stale threshold evaluation; mandatory Analyst review/approval (`pending_review → approved → published`) in PostgreSQL `risk_alerts`; subscriber preference/proximity/cadence/dedupe checks in `notification_deliveries`; anti-impersonation Meteo Rwanda disclaimers. (`TC-09`, Phase 6 #2–3, `notifications-governance.png`) |
| **FR09** | Dashboards and environmental reports summarizing assessment and prediction results | **Verified (PASS)** | `/insights` 30-district dashboard with 5-province comparison, Current-vs-Future comparison, historical charts, and `PDF/HTML`, `CSV`, `JSON` Analytical Reports with hazard scope filtering (`combined`/`flood`/`drought`), provenance, limitations, and XSS/formula neutralization. (`TC-11`, Phase 5 #3–4, `fig15-insights-dashboard.png`, `analytical-report-desktop.png`) |
| **FR10** | Historical trends, contributing risk factors, and analytical metadata | **Verified (PASS)** | Every assessment, prediction, map popup, dashboard card, report, DB row, and AI tool records analysis generation timestamp, observation/target dates, horizon, data sources, native resolution, itemized contributing factors, and methodological limitations. (`TC-07`, `TC-08`, Phase 4 #2–3, Phase 5 #4–5) |
| **NFR11** | Record and evaluate response times under documented test conditions | **Verified (PASS)** | Local page renders `9.5–23.3 ms`; authenticated API routes `5.3–19.3 ms`; live upstream `/api/assessments/current` `3,667 ms` & `/api/predictions` `2,603 ms` (cold upstream fetch + DB write); 18-way concurrent burst max `128.3 ms`. (Section 11.4) |
| **NFR12** | Support concurrent use by Public, Analyst, and Admin users | **Verified (PASS)** | 18 simultaneous mixed-role requests (Public, Analyst, Admin) via `Promise.all` passed 18/18 with exact role HTTP codes (`200`/`403`) and zero session cross-contamination. (`TC-12`) |
| **NFR13** | Modular components and maintainable interfaces | **Verified (PASS)** | Clean separation of pure analytical logic (`src/lib/data/`, `src/lib/alerts/`), server adapters (`src/lib/server/`, `src/lib/db/`), API routes, React Query hooks, and UI components; `tsc` 0 errors, `eslint` 0 errors / 0 warnings. |
| **NFR14** | Handle external service failures and unavailable data gracefully | **Verified (PASS)** | HTTP 503/timeout/malformed/fill-value (`-999`)/stale (`>10d`)/unconfigured provider responses produce explicit `null`/`Unavailable` states with listed missing inputs — never coerced to `0` or `"low risk"`. (`TC-08`, `TC-10`, Phase 3 #4–11, #14) |
| **NFR15** | Protect accounts, analytical data, and notification records | **Verified (PASS)** | Scrypt password hashes, hashed session tokens, rate limiting (`security_rate_limits`), CSRF origin checks (`403`), own-email subscription enforcement (`403`), relational FK integrity, audit trail (`audit_logs`), `npm audit --omit=dev` = 0 vulnerabilities. (`TC-01`–`TC-04`, `TC-10`, `TC-14`, `TC-15`, Phase 2 #1–37) |
| **NFR16** | Confidential provider credentials and sensitive configuration remain server-side | **Verified (PASS)** | Server-only `SENTINEL_CLIENT_ID/SECRET`, `OPENTOPOGRAPHY_API_KEY`, `DATABASE_URL`, `EMAIL_APP_PASSWORD`, `CRON_SECRET`, `GOOGLE_SHEETS_SHARED_SECRET`; automated scan of all **44 emitted browser JS bundles** in `.next/static/chunks/` confirmed **0 secret pattern leaks**. (`TC-10`, `TC-13`) |
| **NFR17** | Support modern browsers and responsive layouts | **Verified (PASS)** | Verified rendering and zero horizontal overflow (`scrollWidth <= innerWidth`) on **Google Chrome** (`1440×900`, `1440×1150`, and mobile `390×844` via CDP device emulation) and **Microsoft Edge** (`1440×900`). (Section 11.5 & Section 12) |
| **NFR18** | Modular, documented architecture consistent with Next.js application | **Verified (PASS)** | Retained Next.js App Router, React, TypeScript, Tailwind, Mapbox, Recharts, PostgreSQL; full technical reports `docs/phase-2` through `docs/phase-7` + updated `README.md`. |
| **NFR19** | Preserve analytical integrity through data validation and reproducible calculations | **Verified (PASS)** | Zero `Math.random()` in `src/`; deterministic unit-tested equations; strict unit/coordinate/date/completeness/freshness validation; reproducible chronological evaluation script (`scripts/evaluate-phase4-predictions.mjs`). (`TC-07`, `TC-08`, Phase 3–4 suites, Phase 6 #4) |
| **NFR20** | Present understandable interfaces for Public, Analyst, and Admin users | **Verified (PASS)** | Role-tailored navigation (`Insights` hidden from Public; `Admin` visible only to Admin), 5-category data badges, clear labels separating current assessment vs experimental predictions vs REMA 2018 baseline, explicit Meteo Rwanda disclaimers. (`TC-11`, Section 12 screenshots) |

---

## 4. Actual User Roles and Permission Matrix

Enforced server-side via `authorize(request, allowedRoles)` (`src/lib/auth/session.ts`) and centralized RBAC predicates in `src/lib/auth/permissions.ts`:

| Capability / API Route | Public (`public_user`) | Analyst (`analyst`, Admin-approved) | Admin (`admin`) |
|---|---|---|---|
| Public pages (`/`, `/references`, `/community`, `/notifications`) | Allowed | Allowed | Allowed |
| Registration (`POST /api/auth/signup`) | Self-signup (`approved`) | Self-signup (`pending`, requires `organization` + Admin approval) | **Blocked (HTTP 403)** — CLI provisioned only |
| Authentication | Password + 6-digit email OTP | Password + 6-digit email OTP (blocked `403` while `pending`/`rejected`) | Password via `POST /api/auth/admin/login` |
| Map, ADM2 boundaries, current assessment & future prediction (`/map`, `/api/boundaries/districts`, `/api/assessments/current`, `/api/predictions`, `/api/chat`) | Allowed (authenticated) | Allowed | Allowed |
| Insights Dashboard & Analytical Report preparation (`/insights`) | **Denied** (`canViewDashboard = false`) | Allowed | Allowed |
| View approved/published public advisories (`GET /api/alerts?scope=public`) | Allowed (server enforces `publicOnly = true`) | Allowed | Allowed |
| View full review queue (`GET /api/alerts`) | Returns `approved_public` only | Allowed (`review_queue`) | Allowed (`review_queue`) |
| Queue persistent candidate alerts (`POST /api/alerts`) | Local preview only (`created: 0`) | Allowed (`pending_review`) | Allowed (`pending_review`) |
| Approve, reject, publish & acknowledge alerts (`POST /api/alerts`) | **Denied (HTTP 403)** | Allowed | Allowed |
| Delete recorded alerts (`POST /api/alerts` `action: 'delete'`) | **Denied (HTTP 403)** | **Denied (HTTP 403)** | Allowed |
| Subscribe & verify own email alerts (`POST /api/notifications/subscribe`) | Own email only (`403` on other email) | Own email only | Own email only |
| Manage users, approve Analysts & toggle `public_user ↔ analyst` (`/api/admin/users`) | **Denied (HTTP 403)** | **Denied (HTTP 403)** | Allowed (cannot grant/demote `admin`; revokes sessions on role change) |
| Configure thresholds, lag limit, radius & authorized data sources (`/api/admin/config`) | **Denied (HTTP 403)** | **Denied (HTTP 403)** | Allowed (`requireAnalystApproval: true` invariant enforced) |
| View subscription metrics & audit logs (`/api/admin/stats`, `/api/audit-logs`) | **Denied (HTTP 403)** | **Denied (HTTP 403)** | Allowed |

---

## 5. Verified Environmental Data Sources and APIs

| Data Source / API | Active Role in ISI App | Native Spatial Resolution | Temporal Coverage & Latency | Auth / Licensing & Access Status |
|---|---|---|---|---|
| **NASA POWER Daily & Climatology API** (`PRECTOTCORR`, `T2M`, `RH2M`, `WS2M`, `ALLSKY_SFC_SW_DWN`) | Current hazard screening, antecedent wetness/drought predictors, 1991–2020 seasonal normals, Insights historical trends | `0.5° lat × 0.625° lon` (~55 × 69 km MERRA-2 / GEOS-IT grid) | Local Solar Time (LST) days; near-real-time ~2–5 day lag (observed `2026-12-01` on `2026-12-05` live test) | Public REST API, no key required; NASA open data. **Live verified (TC-07)**. |
| **Open-Meteo Elevation API** (Copernicus DEM GLO-90) | Point elevation (m) and 5-point ±0.001° centred finite-difference slope & aspect | ~90 m (3 arc-second global DEM, 2021 release) | Static elevation model | Public REST API; CC BY 4.0 (non-commercial) with Open-Meteo & Copernicus attribution. **Live verified (TC-07: Huye 1765 m, 0.37° slope; Nyarugenge 1714 m, 10.0° slope)**. |
| **Open-Meteo Forecast, Flood (GloFAS v4), Seasonal (ECMWF SEAS5) & Archive/Previous Runs APIs** | 1–7d & 8–15d NWP rain/temp/ET0/soil moisture (`ISI-flood-predict-7d-v1`, `ISI-drought-predict-30d-v1`), contextual GloFAS v4 discharge (~5 km), contextual SEAS5 51-member ensemble (~0.4°), zero-leakage evaluation archive | ~11–25 km NWP/ERA5, ~5 km GloFAS v4, ~36–40 km SEAS5 | Operational 1–16d NWP, Days +17..+30 SEAS5, historical archive (~5d lag) | Public REST API; CC BY 4.0 (non-commercial). **Live verified (TC-08 & `fig15-insights-dashboard.png`)**. |
| **Sentinel Hub Statistical & Process API** (`sentinel-2-l2a`) | Quality-screened AOI mean NDVI, NDWI, NDMI (`22×22` grid, ~20 m spacing, `0.004°×0.004°` box) + WMTS overlays | ~10–20 m optical bands (`B03`, `B04`, `B08`, `B11`, `SCL`) | Latest clear scene in 30-day UTC `P1D` window; cloud-limited | Server-side OAuth (`SENTINEL_CLIENT_ID`, `SENTINEL_CLIENT_SECRET`); returns `unconfigured` (`503` on proxy) without server keys. **Fixture & fail-closed verified**. |
| **geoBoundaries gbOpen RWA ADM2 + REMA (2018) Table 3.12** (`data/rwanda-districts.json`) | 30 Rwanda district polygons, point-in-polygon district matching, map choropleths, dated vulnerability baseline | 30 ADM2 polygons (2012 boundary representation) | Static 2012 geometry + 2018 REMA household vulnerability survey | Open Data Rwanda / geoBoundaries (CC BY 4.0) + REMA (2018) *Assessment of Climate Change Vulnerability in Rwanda*, Table 3.12. **30/30 polygons verified**. |
| **NASA GIBS WMTS** (`AIRS_Precipitation_Day`, `MODIS_Terra_Land_Surface_Temp_Day`, `SMAP_L4_Analyzed_Root_Zone_Soil_Moisture`, `MODIS_Water_Mask`) | Visual map overlays on `/map` with corrected metadata/legends | ~250 m to ~25 km (layer-dependent) | Near-real-time (1–3d lag) or static water mask | Public WMTS tiles. Invalid coastal `<10m` LECZ layer removed. |
| **Mapbox GL JS** | Interactive GIS basemap canvas | Tile zoom-dependent | Live vector/satellite basemap | URL-restricted `NEXT_PUBLIC_MAPBOX_TOKEN`; graceful fallback notice when unconfigured. |
| **CHIRPS (`0.05°`) & OpenTopography** *(Non-active)* | Documented candidate higher-resolution rainfall input (CHIRPS) & disabled legacy GeoTIFF stub (OpenTopography) | N/A (not active in current scoring) | N/A | Explicitly documented as non-active on `/references` and in Admin config; no simulated fallback. |

---

## 6. Current Environmental Assessment Algorithms (`ISI-hazard-screen-v1`)

Implemented in `src/lib/data/current-assessment.ts`, `src/lib/data/terrain-context.ts`, and `src/lib/server/spectral-context.ts`:

1. **Input Validation & Freshness Gate**:
   - Validates `geometry.type === 'Point'`, returned coordinate delta `<= 0.001°` WGS84, `header.time_standard === 'LST'`, finite `fill_value` (`-999.0`), exact units (`PRECTOTCORR` in `mm/day`, `T2M` in `°C`), physical bounds (`PRECTOTCORR ∈ [0, 2000]`, `T2M ∈ [-90, 60]`), and `1991–2020` climatology coverage.
   - Queries a 40-day lookback; anchors trailing windows cleanly on paired dates; if observation lag exceeds **10 days** (`isStale = dataLagDays > 10`), both `flood` and `drought` are set to `null`.
2. **Provisional Rainfall-Driven Flood Screen (`flood ∈ [0, 1] | null`)**:
   $$\text{flood} = 0.5 \cdot \operatorname{clamp}_{[0,1]}\!\left(\frac{\text{peak}_{7\text{d}}}{50\text{ mm/day}}\right) + 0.5 \cdot \operatorname{clamp}_{[0,1]}\!\left(\frac{R_{7\text{d}}}{100\text{ mm}}\right)$$
   Requires 7 consecutive valid daily `PRECTOTCORR` readings ending on `asOf` and `!isStale`; otherwise `null`.
3. **Provisional Meteorological Drought Screen (`drought ∈ [0, 1] | null`)**:
   $$D_{30} = 1 - \frac{R_{30\text{d}}}{N_{30\text{d}}}, \qquad \Delta T_{30} = \bar{T}_{30\text{d}} - \bar{T}_{\text{clim},30\text{d}}$$
   $$\text{drought} = 0.8 \cdot \operatorname{clamp}_{[0,1]}(D_{30}) + 0.2 \cdot \operatorname{clamp}_{[0,1]}\!\left(\frac{\Delta T_{30}}{3\text{ }^\circ\text{C}}\right)$$
   Requires 30 consecutive paired valid `PRECTOTCORR` and `T2M` readings, complete day-weighted 1991–2020 monthly climatology with $N_{30\text{d}} > 0$, and `!isStale`; otherwise `null`.
4. **Point Terrain Context (Copernicus DEM GLO-90)**: 5-point ±0.001° centred finite differences ($\Delta y \approx 221\text{ m}$, $\Delta x \approx 222.5\text{ m}$) yielding point elevation (`m`), local slope (`degrees`), and downslope compass aspect (`0–360°`, `null` if flat).
5. **Optical Spectral Context (Sentinel-2 L2A)**: Evalscript V3 `REFLECTANCE` means for NDVI, McFeeters NDWI, and NDMI requiring non-negative reflectances, clear-sky `SCL ∈ {4, 5, 6}`, and `>= 50%` valid pixels.
6. **Separation of Historical Vulnerability**: REMA (2018) Table 3.12 district `exposure` and `vulnerability` are returned in `district.rema2018` and rendered in a separate callout, never added to physical hazard scores. Standardized SPI/SPEI/PDSI remain explicitly withheld rather than approximated from short series.

---

## 7. Flood and Drought Predictive Methodologies

Implemented in `src/lib/data/predictive-workflows.ts`, `src/lib/data/forecast-inputs.ts`, and `src/lib/server/location-prediction.ts`, strictly distinct from current assessments (`analysisType: 'prediction'`):

### 7.1 Short-Term 7-Day Flood Hazard Prediction (`ISI-flood-predict-7d-v1`)
- **Predicted Outcome**: Forward 7-day rainfall-driven flood hazard screen (`0–1` | `null`) on `[Day +1 .. Day +7]` and trigger exceedance (`>= 0.40` moderate / `>= 0.65` high).
- **Geography & Resolution**: Rwanda (30 ADM2 districts); calibrated/verified at NASA POWER `0.5°×0.625°` (~55×69 km) and cross-checked at ERA5 `~11–25 km`, with contextual GloFAS v4 (~5 km), Copernicus DEM (~90 m), and Sentinel-2 (~20 m).
- **Horizon Justification**: **7 days** — quantitative precipitation forecast (QPF) skill in East African convective regimes degrades rapidly past Days 7–10.
- **Required Calibrated Predictors**: Open-Meteo Days `+1..+7` `precipitation_sum` ($F_{7\text{d}}$, $F_{\text{peak}}$), antecedent 7-day NASA POWER `PRECTOTCORR` ($A_{7\text{d}}$, `<=10d` lag), and 1991–2020 7-day seasonal rainfall normal ($\text{Clim}_{7\text{d}}$).
- **Model Equation** (L2-regularized Ridge regression, $\lambda=10$, fitted strictly on chronological training split `2024-03-15..2025-06-30`, $n=2,365$):
  $$\hat{y}_{\text{flood},7\text{d}} = \operatorname{clamp}_{[0,1]}\!\left(0.002 + 0.057\cdot\operatorname{clamp}_{[0,1]}\!\left(\frac{F_{\text{peak}}}{50}\right) + 0.414\cdot\operatorname{clamp}_{[0,1]}\!\left(\frac{F_{7\text{d}}}{100}\right) + 0.106\cdot\operatorname{clamp}_{[0,1]}\!\left(\frac{A_{7\text{d}}}{100}\right) + 0.391\cdot\operatorname{clamp}_{[0,1]}\!\left(\frac{\text{Clim}_{7\text{d}}}{100}\right)\right)$$
- **Classification & Status**: `low` (`<0.40`), `moderate` (`0.40–0.64`), `high` (`>=0.65`), `unavailable` (`null` if any required input is missing/stale). Always labelled `experimental_evaluated` (never artificial confidence or event probability).

### 7.2 Medium-Term 30-Day Drought Hazard Prediction (`ISI-drought-predict-30d-v1`)
- **Predicted Outcome**: Primary **strictly-future 30-day meteorological drought screen** (`[Day +1 .. Day +30]`, zero past overlap) plus companion **60-day cumulative drought trajectory** ending Day `+30` (`[Day -29 .. Day +30]`).
- **Horizon Justification**: **30 days** (distinct from flood's 7-day horizon) because meteorological drought develops across multi-week precipitation deficits and persistent evaporative demand.
- **Required Calibrated Predictors**: Antecedent 30-day NASA POWER drought screen ($D_{\text{ant},30}$, `<=10d` lag), Open-Meteo Days `+1..+7` rainfall deficit ($f_{\text{def},7} = \operatorname{clamp}_{[0,1]}(1 - F_{7\text{d}}/\text{Clim}_{7\text{d}})$), thermal stress ($T_{\text{stress}} = \operatorname{clamp}_{[0,1]}(\max(\Delta T_{\text{ant},30}, \Delta T_{\text{nwp},7})/3)$), and 1991–2020 seasonal target rainfall ($\text{Clim}_{30\text{d}}$, $\text{Clim}_{60\text{d}}$). Supplementary uncalibrated context: Days `+8..+15` NWP rain/ET0/soil moisture, ECMWF SEAS5 51-member Days `+17..+30` median/IQR, Sentinel-2 NDVI/NDMI.
- **Model Equations** (Ridge regression, $\lambda=20$, fitted strictly on `2024-03-15..2025-05-31`, $n=2,215$):
  $$\hat{y}_{\text{drought},30\text{d}} = \operatorname{clamp}_{[0,1]}\!\left(0.292 + 0.053\cdot D_{\text{ant},30} + 0.247\cdot f_{\text{def},7} + 0.034\cdot T_{\text{stress}} - 0.243\cdot\frac{\text{Clim}_{30\text{d}}}{150}\right)$$
  $$\hat{y}_{\text{drought},60\text{d}} = \operatorname{clamp}_{[0,1]}\!\left(0.248 + 0.389\cdot D_{\text{ant},30} + 0.115\cdot f_{\text{def},7} + 0.018\cdot T_{\text{stress}} - 0.129\cdot\frac{\text{Clim}_{60\text{d}}}{150}\right)$$

---

## 8. Predictive Model Evaluation Results *(Reported Separately from Software Testing)*

Predictive evaluation answers a **scientific generalization question** (do forward predictions outperform simple baselines on unseen future periods without data leakage?) and is documented strictly separately from software functional testing (Section 11).

- **Reproducibility**: Executed via `scripts/evaluate-phase4-predictions.mjs` and persisted in `src/lib/data/prediction-evaluation-summary.json` across 5 provincial benchmark districts: **Nyarugenge (Kigali City)**, **Huye (Southern)**, **Rubavu (Western)**, **Musanze (Northern)**, and **Nyagatare (Eastern)**.
- **Anti-Leakage Protocol**: Exact historical lead-day `1..7` NWP runs reconstructed from Open-Meteo Previous Runs API; antecedent NASA POWER observations lagged by 3 days (`[t0-9..t0-3]` / `[t0-32..t0-3]`) to mirror operational latency; strict temporal buffer gaps (**7 days** for flood: `2025-07-01..2025-07-07`; **31 days** for drought: `2025-06-01..2025-07-01`) eliminate target overlap between training and held-out test splits.

### 8.1 Held-Out Chronological Flood Evaluation (`2025-07-08` to `2026-11-17`, $n = 2,490$)

| Ground Truth & Model | RMSE | MAE | Bias | Pearson $r$ | $SS_{\text{clim}}$ | $SS_{\text{pers}}$ | Trigger $\ge 0.40$ Prec / Rec / F1 / CSI |
|---|---:|---:|---:|---:|---:|---:|---:|
| **POWER truth — Climatology baseline** | 0.2251 | 0.1603 | +0.0354 | 0.2429 | 0.0000 | +0.1547 | 0.122 / 0.218 / 0.156 / 0.085 |
| **POWER truth — Persistence baseline** | 0.2448 | 0.1581 | −0.0077 | 0.2057 | −0.1830 | 0.0000 | 0.187 / 0.177 / 0.182 / 0.100 |
| **POWER truth — Raw Open-Meteo NWP** | 0.2069 | 0.1389 | +0.0381 | 0.4211 | +0.1553 | +0.2860 | 0.222 / 0.306 / 0.257 / 0.148 |
| **POWER truth — `ISI-flood-predict-7d-v1`** | **0.1883** | **0.1362** | +0.0510 | **0.4562** | **+0.2999** | **+0.4082** | **0.287 / 0.284 / 0.285 / 0.166** |
| **ERA5 truth — Climatology baseline** | 0.1479 | 0.1095 | −0.0173 | 0.5114 | 0.0000 | +0.2457 | 0.000 / 0.000 / 0.000 / 0.000 |
| **ERA5 truth — Persistence baseline** | 0.1703 | 0.1252 | −0.0039 | 0.4877 | −0.3257 | 0.0000 | 0.272 / 0.263 / 0.267 / 0.154 |
| **ERA5 truth — `ISI-flood-predict-7d-v1`** | **0.1154** | **0.0866** | +0.0263 | **0.7495** | **+0.3915** | **+0.5410** | **0.449 / 0.446 / 0.448 / 0.288** |

*Per-province POWER-truth skill ($n=498$ each)*: Positive $SS_{\text{clim}}$ and $SS_{\text{pers}}$ in all 5 provinces — Nyarugenge (`+0.351 / +0.345`), Huye (`+0.286 / +0.309`), Rubavu (`+0.228 / +0.453`), Musanze (`+0.253 / +0.471`), Nyagatare (`+0.398 / +0.433`).

### 8.2 Held-Out Chronological Drought Evaluation (`2025-07-02` to `2026-10-25`, $n = 2,405$)

| Target Window & Model | RMSE | MAE | Bias | Pearson $r$ | $SS_{\text{clim}}$ | $SS_{\text{pers}}$ | Trigger $\ge 0.40$ Prec / Rec / F1 / CSI |
|---|---:|---:|---:|---:|---:|---:|---:|
| **Strictly-future 30d — Climatology** | 0.2925 | 0.2501 | −0.0215 | 0.2971 | 0.0000 | +0.3933 | 0.604 / 0.717 / 0.656 / 0.488 |
| **Strictly-future 30d — Persistence** | 0.3755 | 0.3031 | +0.0064 | 0.1201 | −0.6482 | 0.0000 | 0.352 / 0.373 / 0.362 / 0.221 |
| **Strictly-future 30d — `ISI-drought-predict-30d-v1`** | **0.2703** | **0.2188** | −0.0634 | **0.3925** | **+0.1459** | **+0.4818** | **0.554 / 0.345 / 0.425 / 0.270** |
| **Cumulative 60d at Day +30 — Climatology** | 0.2786 | 0.2286 | +0.0023 | 0.2419 | 0.0000 | −0.4901 | 0.552 / 0.659 / 0.601 / 0.430 |
| **Cumulative 60d at Day +30 — Persistence** | 0.2282 | 0.1633 | +0.0480 | 0.6544 | +0.3289 | 0.0000 | 0.554 / 0.696 / 0.617 / 0.446 |
| **Cumulative 60d at Day +30 — `ISI-drought-predict-30d-v1`** | **0.1897** | **0.1485** | −0.0179 | **0.6396** | **+0.5362** | **+0.3088** | **0.806 / 0.624 / 0.703 / 0.542** |

*Scientific interpretation & honest trade-offs*: On strictly-future 30d drought, incorporating 7-day NWP deficit lifted skill from `-0.013` (11-year pure-antecedent ablation) to `+0.146` vs Climatology across all 5 provinces (`+0.083` to `+0.203`), improving continuous RMSE/MAE/$r$ while showing conservative Ridge mean-shrinkage (lower binary recall `0.345` at `>= 0.40` compared to dry-season bulk climatology `0.717`). On the 60-day cumulative trajectory, `ISI-drought-predict-30d-v1` outperforms both baselines on RMSE (`0.1897`), MAE (`0.1485`), Precision (`0.806`), F1 (`0.703`), and CSI (`0.542`). Both models remain **experimental** pending Meteo Rwanda rain-gauge and verified impact-event validation.

---

## 9. Actual Database Schema and Data Dictionary

**Verified Engine**: PostgreSQL 17 (`pg 8.11.5`, schema bootstrap in `src/lib/db/postgres.ts` using non-destructive `CREATE TABLE IF NOT EXISTS` and `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` inside an advisory-locked transaction). All 9 physical tables were created and verified in live PostgreSQL 17 (`TC-14`).

### 9.1 Mapping Chapter 3 Logical Entities to Physical Tables

| Thesis Logical Entity | Physical PostgreSQL Table(s) | Relationships & Cardinality |
|---|---|---|
| `users` | `users`, `auth_sessions`, `security_rate_limits` | `users (1) ──< (0..*) auth_sessions` (`ON DELETE CASCADE`) |
| `environmental_data` | `environmental_analyses` (`analysis_type = 'assessment'`) | `users (1) ──< (0..*) environmental_analyses` (`created_by`, `ON DELETE SET NULL`) |
| `risk_predictions` | `environmental_analyses` (`analysis_type = 'prediction'`) | Distinguished by `analysis_type` (`assessment | prediction`), `horizon_days`, `target_from`, `target_to`, `target_at` |
| `alerts` | `risk_alerts` | `environmental_analyses (1) ──< (0..*) risk_alerts` (`analysis_id`); `users (1) ──< (0..*) risk_alerts` (`created_by`, `reviewed_by`) |
| `notifications` | `notification_deliveries`, `subscriptions` | `risk_alerts (1) ──< (0..*) notification_deliveries` (`ON DELETE CASCADE`); `subscriptions (1) ──< (0..*) notification_deliveries` (`ON DELETE SET NULL`); `users (1) ──< (0..*) subscriptions` |
| *(Governance Extensions)* | `system_settings`, `audit_logs` | `users (1) ──< (0..*) system_settings` (`updated_by`); append-only governance trail in `audit_logs` |

### 9.2 Physical Data Dictionary (Verified Against `src/lib/db/postgres.ts`)

- **`users`**: `id UUID PK DEFAULT gen_random_uuid()`, `email VARCHAR(255) NOT NULL`, `name VARCHAR(255) NOT NULL`, `role VARCHAR(50) NOT NULL CHECK (role IN ('public_user','analyst','admin'))`, `password_hash VARCHAR(255)`, `organization VARCHAR(255)`, `approval_status VARCHAR(50) DEFAULT 'approved' CHECK (approval_status IN ('pending','approved','rejected'))`, `created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP`, `UNIQUE (email, role)`.
- **`auth_sessions`**: `token_hash TEXT PK`, `user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE`, `role VARCHAR(50) NOT NULL`, `otp_hash TEXT`, `attempts INTEGER NOT NULL DEFAULT 0`, `expires_at TIMESTAMPTZ NOT NULL`.
- **`security_rate_limits`**: `bucket TEXT PK`, `hits INTEGER NOT NULL`, `expires_at TIMESTAMPTZ NOT NULL`.
- **`environmental_analyses`**: `id BIGSERIAL PK`, `analysis_type VARCHAR(20) NOT NULL CHECK (analysis_type IN ('assessment','prediction'))`, `hazard_type VARCHAR(20) NOT NULL CHECK (hazard_type IN ('flood','drought','combined'))`, `method VARCHAR(64) NOT NULL`, `status VARCHAR(40) NOT NULL`, `district VARCHAR(120)`, `lat DOUBLE PRECISION NOT NULL`, `lon DOUBLE PRECISION NOT NULL`, `generated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP`, `observed_from DATE`, `observed_to DATE`, `horizon_days INTEGER`, `target_from DATE`, `target_to DATE`, `target_at TIMESTAMPTZ`, `score DOUBLE PRECISION`, `classification VARCHAR(32)`, `source_summary TEXT`, `contributing_factors JSONB`, `limitations JSONB`, `created_by UUID REFERENCES users(id) ON DELETE SET NULL`, `payload JSONB NOT NULL`. Index: `idx_environmental_analyses_lookup (analysis_type, district, generated_at DESC)`.
- **`risk_alerts`**: `id VARCHAR(100) PK`, `analysis_id BIGINT REFERENCES environmental_analyses(id) ON DELETE SET NULL`, `analysis_type VARCHAR(20) NOT NULL CHECK (analysis_type IN ('assessment','prediction'))`, `hazard_type VARCHAR(20) NOT NULL CHECK (hazard_type IN ('flood','drought'))`, `severity VARCHAR(20) NOT NULL CHECK (severity IN ('warning','critical'))`, `score INTEGER NOT NULL CHECK (score BETWEEN 0 AND 100)`, `threshold INTEGER NOT NULL CHECK (threshold BETWEEN 0 AND 100)`, `method VARCHAR(64)`, `horizon_days INTEGER`, `target_from DATE`, `target_to DATE`, `target_at TIMESTAMPTZ`, `data_freshness_as_of DATE`, `district VARCHAR(120)`, `lat DOUBLE PRECISION NOT NULL`, `lon DOUBLE PRECISION NOT NULL`, `location_label VARCHAR(160)`, `message TEXT NOT NULL`, `source_summary TEXT`, `contributing_factors JSONB`, `limitations JSONB`, `review_status VARCHAR(24) NOT NULL DEFAULT 'pending_review' CHECK (review_status IN ('pending_review','approved','rejected','published'))`, `created_by UUID REFERENCES users(id) ON DELETE SET NULL`, `created_by_email VARCHAR(255)`, `reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL`, `reviewed_by_email VARCHAR(255)`, `reviewed_at TIMESTAMPTZ`, `review_notes TEXT`, `published_at TIMESTAMPTZ`, `acknowledged BOOLEAN NOT NULL DEFAULT FALSE`, `acknowledged_by VARCHAR(255)`, `acknowledged_at TIMESTAMPTZ`, `dedupe_key VARCHAR(160) UNIQUE`, `created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP`.
- **`subscriptions`**: `id VARCHAR(100) PK`, `user_id UUID REFERENCES users(id) ON DELETE SET NULL`, `email VARCHAR(255) UNIQUE NOT NULL`, `lat DOUBLE PRECISION NOT NULL`, `lon DOUBLE PRECISION NOT NULL`, `location VARCHAR(255)`, `district VARCHAR(120)`, `channel VARCHAR(30) NOT NULL DEFAULT 'email'`, `preferences JSONB NOT NULL`, `is_active BOOLEAN DEFAULT FALSE`, `created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP`, `last_notified TIMESTAMP`, `verified_at TIMESTAMP`, `unsubscribe_token VARCHAR(255) UNIQUE NOT NULL`.
- **`notification_deliveries`**: `id BIGSERIAL PK`, `alert_id VARCHAR(100) NOT NULL REFERENCES risk_alerts(id) ON DELETE CASCADE`, `subscription_id VARCHAR(100) REFERENCES subscriptions(id) ON DELETE SET NULL`, `recipient_email VARCHAR(255) NOT NULL`, `channel VARCHAR(30) NOT NULL DEFAULT 'email' CHECK (channel IN ('email','in_app'))`, `status VARCHAR(30) NOT NULL CHECK (status IN ('pending','sent','failed','skipped_duplicate','skipped_ineligible'))`, `dedupe_key VARCHAR(200) NOT NULL UNIQUE`, `approved_by UUID REFERENCES users(id) ON DELETE SET NULL`, `error_message TEXT`, `attempted_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP`, `delivered_at TIMESTAMPTZ`.
- **`system_settings`**: `setting_key VARCHAR(100) PK`, `value JSONB NOT NULL`, `updated_by UUID REFERENCES users(id) ON DELETE SET NULL`, `updated_by_email VARCHAR(255)`, `updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP`.
- **`audit_logs`**: `id BIGSERIAL PK`, `action TEXT NOT NULL`, `data JSONB NOT NULL`.

---

## 10. Verified Notification and Reporting Workflows

### 10.1 Indicative Environmental Risk Notification Workflow (FR08)
1. **Candidate Creation**: Valid, non-stale `assessment` or `prediction` outputs exceeding Admin-configured thresholds (`system_settings`) generate deduplicated `risk_alerts` rows with `review_status = 'pending_review'` and FK `analysis_id → environmental_analyses(id)`.
2. **Authorized Analyst Review**: Public callers cannot see `pending_review` alerts (`GET /api/alerts` filters strictly to `approved`/`published`). Analysts/Admins inspect candidates in `/insights` (`Reviews` tab) or `/admin` and invoke `POST /api/alerts` (`approve` or `reject`), persisted with `reviewed_by`, `reviewed_at`, `review_notes`, and an `audit_logs` entry.
3. **Controlled Publication & Delivery**: Either Analyst/Admin (`action: 'publish'`) or scheduled Cron (`POST /api/notifications/send`, `CRON_SECRET` Bearer) checks `review_status === 'approved'` and freshness (`isAlertFreshForPublication`), evaluates verified subscribers (`isActive`, hazard preference, `minSeverity`, district/Haversine radius `notificationRadiusKm`, cadence `immediate`/`daily`/`weekly`, and `dedupe_key`), sends HTML/text emails explicitly citing **Indicative ISI Research Notification** and **Meteo Rwanda**, records `sent`/`failed`/`skipped_*` in `notification_deliveries`, and transitions the alert to `published`.

### 10.2 Analytical Reporting & Grounded AI Chat Workflows (FR09, FR10)
- **Analytical Reports (`src/lib/reports/export-report.ts`)**: Exportable from `/insights` and `/map` popup in **PDF/HTML**, **CSV**, and **JSON** with hazard scope filtering (`combined`, `flood`, `drought`). Contains Region/ADM2/Province, Observation & Target Periods, Section 1 (Current Assessment), Section 2 (Experimental 7d/30d Predictions + Evaluation Summary), Section 3 (Current vs Future Comparison), Section 4 (Contributing Factors), Section 5 (Data Sources & Spatial Resolutions), Separate REMA (2018) Table 3.12 Vulnerability Callout, and Limitations. Sanitizes CSV formulas (`'=` prefix) and HTML (`escapeHtml`).
- **Grounded AI Chat (`src/lib/ai/config.ts`, `src/lib/ai/tools.ts`, `src/lib/context/location-resolver.ts`)**: Resolves all 30 Rwanda ADM2 districts + town aliases to verified polygon interior points, treats client UI summaries as unverified snapshots requiring live server tool execution, distinguishes all 5 data categories, and prohibits fabricated numbers, probabilities, or official warning directives.

---

## 11. Actual Software Test Results *(Separate from Predictive Model Evaluation)*

### 11.1 Execution Environment & Commit Identifiers
- **OS & Hardware Host**: Windows (`win32`), local workstation
- **Runtime**: Node.js `v22.18.0`, npm `10.9.3`, Next.js `15.5.29` (Turbopack), PostgreSQL `17.6` (`C:\Program Files\PostgreSQL\17\bin`)
- **Browsers Tested**: Google Chrome (`--headless=new` via CDP) and Microsoft Edge (`msedge.exe --headless=new` via CDP)
- **Reviewed Codebase**: Phase 6 commit `f9d11ba8a2f509c169d225c4b0226fb6c0240df7` + Phase 7 verification branch `feature/phase-7-final-verification` (including the UTC+2 `DATE` parsing bug fix in `src/lib/db/alerts-db.ts` discovered during `TC-09`)

### 11.2 Defect Discovered and Resolved During Phase 7 Integration Testing
During live PostgreSQL 17 integration testing (`TC-09`) in Rwanda timezone (`UTC+2` / CAT), `POST /api/notifications/send` skipped a freshly approved today-dated prediction alert as stale (`skippedStaleAlerts: 1`). Root cause: `node-postgres` (`pg`) parses PostgreSQL `DATE` columns into local-midnight `Date` objects (`2026-12-05T00:00:00+02:00`), so calling `.toISOString().slice(0, 10)` in `src/lib/db/alerts-db.ts` (`toIsoDate`) shifted every `DATE` column backwards by one calendar day (`2026-12-04`) in positive UTC offsets. **Fix**: Updated `toIsoDate` in `src/lib/db/alerts-db.ts` to format `Date` values using local calendar components (`getFullYear()`, `getMonth() + 1`, `getDate()`), rebuilt the production bundle, and re-verified `TC-09` (`sent: 1`, `skippedStaleAlerts: 0`). Additionally aligned `tests/phase2-security.mjs` line 115 from `400` to `403` to match Phase 6's stricter `403 Forbidden` response for Admin self-registration.

### 11.3 Static Analysis, Security Audit, Build & Unit/Regression Suites

| Command / Suite | Scope | Expected | Observed | Status |
|---|---|---|---|---|
| `npx tsc --noEmit --incremental false` | Full TypeScript type check | 0 diagnostics | `exit 0`, **0 errors** | **PASS** |
| `npm run lint` | ESLint across entire codebase | 0 errors | `exit 0`, **0 errors, 0 warnings** | **PASS** |
| `npm audit --omit=dev` | Production dependency vulnerabilities | 0 known vulnerabilities | `found 0 vulnerabilities` (5 Dec 2026) | **PASS** |
| `npm run build` | Next.js 15.5.29 Turbopack production compile + static generation | All routes build cleanly | `exit 0`, **41/41 routes built** (`7.6s` compile) | **PASS** |
| `node tests/phase2-apps-script.mjs` | Authenticated Google Apps Script VM adapter | Reject GET/bad secret; allow valid POST | All assertions passed (`exit 0`) | **PASS** |
| `node tests/phase2-security.mjs` *(PostgreSQL 17 + SMTP + `next start`)* | Auth, OTP, cookies, CSRF, provider proxies, Admin approval | 37/37 HTTP expectations pass | **37/37 passed** (`exit 0`) | **PASS** |
| `node --test tests/phase3-environmental-assessment.mjs` | NASA POWER validation, lag/gaps/fill-values, DEM slope, Sentinel-2 L2A, 30 ADM2 polygons | 14/14 unit tests pass | **14/14 passed** | **PASS** |
| `node --test tests/phase4-predictive-analysis.mjs` | 7d flood & 30d drought predictors, anti-leakage summary, assessment vs prediction guards | 6/6 test groups pass | **6/6 passed** | **PASS** |
| `node --test tests/phase5-gis-dashboards-reporting.mjs` | 30/30 ADM2 self-containment, GIS layers, risk comparison, CSV/HTML/JSON reports, AI grounding | 5/5 test groups pass | **5/5 passed** | **PASS** |
| `node --test tests/phase6-notifications-roles-db.mjs` | RBAC, alert engine, Analyst approval/eligibility/delivery, DB schema, zero `Math.random` | 4/4 test groups pass | **4/4 passed** | **PASS** |

### 11.4 Phase 7 Comprehensive End-to-End Integration Test Log (`tests/phase7-comprehensive-verification.mjs`)
Executed against disposable **PostgreSQL 17.6**, loopback **SMTP**, freshly built production **Next.js 15.5.29 (`next start`)**, and **live NASA POWER & Open-Meteo APIs** (`2026-12-05T21:40:19Z`):

| Case | Req(s) | Test Description | Expected Result | Observed Result | Time | Status |
|---|---|---|---|---|---|---|
| **TC-01** | FR01, NFR15 | Public/Analyst registration & Admin self-signup denial | Public `201` approved, Analyst `201` pending, Admin self-signup `403` | Admin self-signup `403`; Public `approved`; Analyst `pending` | 838 ms | **PASS** |
| **TC-02** | FR02, NFR15 | Password + single-use OTP, cookie flags, pending block, replay guard | Pending `403`, bad pw `401`, OTP `200` (`HttpOnly; SameSite=Lax; Secure`), replay `401` | Pending `403`; bad pw `401`; 6-digit OTP received over SMTP & verified; replay `401` | 347 ms | **PASS** |
| **TC-03** | FR01–03 | Provisioned Admin login, Analyst approval & Analyst OTP login | Admin `200`, approve `200`, Analyst OTP login `200` | Admin provisioned via scrypt & logged in; Analyst approved & verified via OTP | 458 ms | **PASS** |
| **TC-04** | FR03, NFR15 | Server-side Public/Analyst/Admin RBAC, no Admin promotion, session revocation | Public/Analyst `403` on Admin routes; Admin promotion `403`; role toggle revokes session | 4/4 Admin routes `403` for Public/Analyst & `200` for Admin; elevation `403`; session revoked | 84 ms | **PASS** |
| **TC-05** | FR03 | Admin system config & authorized data-source persistence | Invalid config `400`; valid config `200` persisted; `requireAnalystApproval` forced `true` | Invalid `400`; valid `(62/66, 45 km)` persisted in `system_settings`; invariant held | 18 ms | **PASS** |
| **TC-06** | FR04, FR07 | Authenticated GIS district boundaries (`GET /api/boundaries/districts`) | Anonymous `401`; authenticated `200` with 30 ADM2 polygons & REMA 2018 | 30 ADM2 polygons returned in `7.4 ms` (Huye vuln=`0.566`, exp=`0.394`) | 16 ms | **PASS** |
| **TC-07** | FR04, FR05, NFR19 | Live current assessment for Huye (`-2.5967, 29.7392`) & DB write | Out-of-Rwanda `400`; Huye `200` with `ISI-hazard-screen-v1` + `environmental_analyses` row | Out-of-Rwanda `400`; Huye live `flood=0.2278`, `drought=0.0337`, `asOf=2026-12-01`, `elev=1765 m`, `slope=0.37°`, DB `id=1` | 3,667 ms | **PASS** |
| **TC-08** | FR06, FR10, NFR19 | Live 7d flood & 30d drought predictions for Huye & DB writes | `200` with distinct 7d & 30d methods + 2 `environmental_analyses` rows with `target_at` | Live `flood7d=0.3459 (low)`, `drought30d=0.1142 (low)`, DB `ids=[2, 3]` with `target_at` | 2,603 ms | **PASS** |
| **TC-09** | FR08, FR03 | Full notification governance: candidate → Analyst approval → subscribe/verify → Cron email → dedupe → Admin delete | Pending hidden from Public; approve+Cron sends 1 email with Meteo Rwanda disclaimer; re-run sends 0; Analyst delete `403`; Admin delete `200` | Candidate created & deduped; Public hidden; verified subscriber received 1 indicative email citing Meteo Rwanda; re-run `0`; Analyst delete `403`; Admin delete `200` | 128 ms | **PASS** |
| **TC-10** | FR04, NFR14, NFR16 | Provider proxy validation, fail-closed creds, chat auth, CSRF | Invalid product `400`, missing Sentinel/Terrain `503`, anon chat `401`, cross-origin `403` | All 5 security/failure guards returned exact expected HTTP status | 27 ms | **PASS** |
| **TC-11** | FR07, FR09, NFR20 | All 8 application routes render cleanly on production build | HTTP `200` across `/`, `/references`, `/notifications`, `/map`, `/insights`, `/admin`, `/ai-chat`, `/community` | 8/8 routes HTTP `200` (`9.5–23.3 ms` each); title & REMA text verified | 114 ms | **PASS** |
| **TC-12** | NFR11, NFR12 | Concurrent multi-role access (18 simultaneous mixed-role requests) | 18/18 exact HTTP codes (`200`/`403`) & zero session cross-bleed | 18/18 passed (`min 10.7 ms`, `max 128.3 ms`, zero bleed) | 131 ms | **PASS** |
| **TC-13** | NFR16 | Client JS bundle secret leak scan (`.next/static/chunks/*.js`) | 0 matches for server env var names or legacy secrets | Scanned **44 browser JS chunks**; **0 secret tokens found** | 55 ms | **PASS** |
| **TC-14** | FR01–08, NFR15 | PostgreSQL physical schema & row verification (`information_schema`) | All 9 tables exist with verified persisted rows | 9/9 tables verified (`users=4`, `auth_sessions=3`, `environmental_analyses=3`, `subscriptions=1`, `system_settings=1`, `audit_logs=16`, `security_rate_limits=11`; `risk_alerts=0` & `notification_deliveries=0` confirmed `ON DELETE CASCADE` after TC-09 Admin delete) | 31 ms | **PASS** |
| **TC-15** | FR02, NFR15 | Clean sign-out & session revocation | `DELETE /api/auth/session` `200` & subsequent session `user: null` | Revoked cleanly; subsequent `GET /api/auth/session` returned `user: null` | 15 ms | **PASS** |

### 11.5 Recorded Response-Time & Cross-Browser Evidence (`NFR11`, `NFR12`, `NFR17`)
- **Local Production Page Renders (`next start`)**: `/` `23.3 ms`, `/references` `12.8 ms`, `/map` `11.8 ms`, `/notifications` `11.3 ms`, `/insights` `10.2 ms`, `/community` `10.1 ms`, `/admin` `9.7 ms`, `/ai-chat` `9.5 ms`.
- **Authenticated Local/DB API Operations**: `GET /api/audit-logs` `5.3 ms`, `GET /api/admin/users` `6.9 ms`, `GET /api/admin/config` `6.9 ms`, `GET /api/boundaries/districts` `7.4 ms`, `GET /api/admin/stats` `7.7 ms`, `POST /api/alerts` `19.3 ms`, `POST /api/auth/login` (scrypt + SMTP) `101.0 ms`.
- **Live Upstream Environmental API Operations (incl. external network + PostgreSQL insert)**: `GET /api/assessments/current` `3,667 ms` total; `GET /api/predictions` `2,603 ms` total.
- **18-Way Concurrent Mixed-Role Burst**: Public (`n=6`, median `97.7 ms`, max `108.5 ms`), Public-denied (`n=3`, max `103.3 ms`), Analyst (`n=3`, max `128.3 ms`), Analyst-denied (`n=3`, max `70.7 ms`), Admin (`n=3`, max `78.8 ms`).
- **Cross-Browser & Responsive Verification (`NFR17`)**: Tested on **Google Chrome** (`1440×900`, `1440×1150`, and mobile `390×844` via CDP device emulation) and **Microsoft Edge** (`1440×900`). All 12 captured views rendered cleanly with **`scrollWidth <= innerWidth` (0 horizontal overflow)**.

---

## 12. Updated Application Screenshots

All 12 Phase 7 screenshots were captured from the live production Next.js build (`next start` + PostgreSQL 17 + real live NASA POWER / Open-Meteo data) into `docs/screenshots/phase-7/`, supplementing the Phase 5 printable report capture (`docs/screenshots/phase-5/analytical-report-desktop.png`):

| Screenshot File | Browser & Viewport | Auth Role | Recommended Thesis Mapping |
|---|---|---|---|
| `docs/screenshots/phase-7/fig12-home-hero.png` | Chrome `1440×900` | Public (Anon) | **Figure 12**: ISI Climate Risk Prediction and Visualization Platform (REMA case-study hero & navigation) |
| `docs/screenshots/phase-7/fig13-home-features.png` | Chrome `1440×900` | Public (Anon) | **Figure 13**: Environmental Monitoring & Analysis Features Section (Interactive Maps, Risk Analytics, Indicative Notifications, Satellite Data) |
| `docs/screenshots/phase-7/fig14-home-data-sources.png` | Chrome `1440×900` | Public (Anon) | **Figure 14**: Environmental Data Sources Section (NASA POWER, CHIRPS candidate note, Sentinel Hub) |
| `docs/screenshots/phase-7/fig15-insights-dashboard.png` | Chrome `1440×1100` | **Analyst** | **Figure 15**: Climate Insights Dashboard (30-district filter, 5-category badges, live Nyarugenge assessment vs 7d flood & 30d drought predictions, GloFAS v4 & DEM context) |
| `docs/screenshots/phase-7/fig16-map-module.png` | Chrome `1440×900` | **Analyst** | **Figure 16**: Interactive GIS Map Module *(Note: shows authentic Geographical Filter & GIS Layers sidebar; live Mapbox WebGL basemap tiles require `NEXT_PUBLIC_MAPBOX_TOKEN` on an authorized Vercel Preview capture)* |
| `docs/screenshots/phase-7/fig17-references.png` | Chrome `1440×1000` | Public (Anon) | **Figure 17**: References and Data Sources Page (Active providers, resolutions, CC BY 4.0 / REMA 2018 attribution, non-active CHIRPS/OpenTopography disclosure) |
| `docs/screenshots/phase-7/notifications-governance.png` | Chrome `1440×1050` | **Public** | New Appendix / Chapter 4 Evidence: Public Notifications & Analyst-Approved Indicative Advisories (with `Insights` hidden from Public nav & Meteo Rwanda disclaimer) |
| `docs/screenshots/phase-7/admin-governance.png` | Chrome `1440×1150` | **Admin** | New Appendix / Chapter 4 Evidence: Admin Governance Dashboard (User Accounts Directory, PostgreSQL Schema status, System Configuration & Authorized Data Sources) |
| `docs/screenshots/phase-7/mobile-home-390x844.png` | Chrome `390×844` (Mobile) | Public (Anon) | Responsive Design Evidence (`NFR17`, zero horizontal overflow) |
| `docs/screenshots/phase-7/mobile-notifications-390x844.png` | Chrome `390×844` (Mobile) | **Public** | Responsive Mobile Notifications Evidence (`NFR17`) |
| `docs/screenshots/phase-7/edge-home-1440x900.png` | **Microsoft Edge** `1440×900` | Public (Anon) | Cross-Browser Compatibility Evidence (`NFR17`) |
| `docs/screenshots/phase-7/edge-references-1440x900.png` | **Microsoft Edge** `1440×900` | Public (Anon) | Cross-Browser Compatibility Evidence (`NFR17`) |
| `docs/screenshots/phase-5/analytical-report-desktop.png` | Chrome `1280×1750` | Printable HTML | Analytical Climate Risk Report Evidence (`FR09`, Huye District, all 5 sections + REMA 2018 callout) |

---

## 13. Complete List of Modified and Added Source Files (`08198ddb` → Phase 7)

Across Phases 2–6 (`git diff --shortstat 08198ddb..f9d11ba`: **157 files changed, +16,613 / −11,046 lines**), plus Phase 7 verification additions:

- **Config, Scripts & Data (12)**: `.gitignore`, `README.md`, `next.config.ts`, `package.json`, `package-lock.json`, `data/rwanda-districts.json` *(added)*, `google-apps-script/Code.gs`, `google-apps-script/README.md`, `scripts/evaluate-phase4-predictions.mjs` *(added)*, `scripts/provision-admin.mjs` *(added)*, `scripts/reset-postgres-password.sh`, `scripts/test-email-setup.ts`. *(Removed from Git tracking while preserving local copies: `data/alerts.json`, `data/audit-logs.json`, `data/subscriptions.json`; deleted obsolete `scripts/patch-pg-empty-password.mjs` and `src/lib/db/otps-db.ts`.)*
- **App Pages & Layouts (18)**: `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/notifications/page.tsx`, `src/app/(routes)/admin/page.tsx`, `src/app/(routes)/ai-chat/page.tsx`, `src/app/(routes)/community/page.tsx`, `src/app/(routes)/references/page.tsx`, `src/app/(routes)/insights/page.tsx`, `src/app/(routes)/insights/components/{climate-indices-dashboard,extreme-weather-events,risk-analytics,satellite-analytics}.tsx`, `src/app/(routes)/map/page.tsx`, `src/app/(routes)/map/components/{layer-controls,layer-legend,location-data-panel,map-container,map-legend,risk-summary}.tsx`.
- **API Route Handlers (23)**: `src/app/api/admin/{config,stats,users}/route.ts`, `src/app/api/agriculture/recommendation/route.ts`, `src/app/api/alerts/route.ts`, `src/app/api/assessments/current/route.ts`, `src/app/api/audit-logs/route.ts`, `src/app/api/auth/{admin/login,login,otp/send,otp/verify,session,signup}/route.ts`, `src/app/api/boundaries/districts/route.ts`, `src/app/api/chat/route.ts`, `src/app/api/notifications/{send,subscribe}/route.ts`, `src/app/api/predictions/route.ts`, `src/app/api/proxy/{chirps,elevation,nasa-power,sentinel-hub,terrain}/route.ts`.
- **UI Components & Hooks (25)**: `src/components/{ClimateRiskPopup,admin-config-panel,ai-risk-predictor,alerts-management-panel,approved-advisories-feed,auth-guard,auth-modal,climate-chat,climate-notifications,current-assessment-card,download-report-button,future-predictions-card,global-ai-assistant,hero-section,insights-ai-helper,location-analytics-panel,notify-me,risk-comparison-card}.tsx`; `src/hooks/{use-deep-historical-data,use-early-warning-alerts,use-extreme-weather-events,use-historical-climate-data,use-landslide-risk,use-location-analytics,use-location-predictions}.ts`.
- **Core Libraries (`src/lib/*`, 53)**: `ai/{config,tools}.ts`; `alerts/{alert-engine,notification-workflow}.ts`; `api/{agriculture,climate-indices,extreme-weather,open-meteo,opentopography,satellite-data,sentinel-hub,srtm}.ts`; `audit.ts`; `auth/{login,permissions,session}.ts`; `context/{knowledge-base/data-sources.json,location-resolver.ts,prompt-builder.ts,types.ts}`; `data/{climate-prediction-30d,current-assessment,drought-risk-index,flood-prediction,flood-risk-index,forecast-inputs,map-layers,predictive-workflows,risk-comparison,rwanda-districts,terrain-context}.ts`, `data/prediction-evaluation-summary.json`; `db/{alerts-db,analyses-db,audit-logs-db,google-sheets-db,notifications-db,postgres,settings-db,users-db}.ts` *(including Phase 7 UTC+2 `toIsoDate` fix in `alerts-db.ts`)*; `email/{mailer,templates}.ts`; `providers/query-provider.tsx`; `recommendations/risk-recommendations.ts`; `reports/export-report.ts`; `server/{district-context,location-assessment,location-prediction,provider-request,sentinel-products,spectral-context}.ts`; `store/auth-store.ts`; `types/{alerts,audit-log,user}.ts`; `utils/escape-html.ts`.
- **Tests & Documentation (Phase 2–7)**: `tests/{phase2-apps-script,phase2-security,phase3-environmental-assessment,phase4-predictive-analysis,phase5-gis-dashboards-reporting,phase6-notifications-roles-db,phase7-comprehensive-verification}.mjs`; `docs/phase-{2..7}-*.md`; `docs/screenshots/phase-5/*.png`; `docs/screenshots/phase-7/*.png`.

---

## 14. Known Limitations and Unresolved Issues

1. **Unvalidated Current Screening Thresholds**: `ISI-hazard-screen-v1` benchmarks (`50 mm/day`, `100 mm/7d`, `+3 °C`) and weights (`0.5/0.5`, `0.8/0.2`) are provisional academic screening thresholds, not calibrated event probabilities or hydrological inundation thresholds.
2. **Coarse Meteorological Grid & Latency**: NASA POWER's `0.5° × 0.625°` (~55 × 69 km) grid spans multiple Rwandan catchments and lags ~2–5 days behind real time; localized flash floods and steep valley landslides require finer rainfall/hydrological inputs (e.g., Meteo Rwanda rain gauges, CHIRPS `0.05°`, hydraulic modeling).
3. **Sub-Seasonal Drought Ceiling & Gauge Validation Gap**: Strictly-future 30-day drought predictability beyond Days 7–10 is modest ($SS_{\text{clim}} = +0.146$, $r = 0.393$, recall `0.345` at `>= 0.40`). Neither predictive model has been validated against Meteo Rwanda station gauges or verified disaster-impact records; ECMWF SEAS5 and Sentinel-2 indices are currently displayed as uncalibrated supplementary context.
4. **Optional Credentials Outside Local Test Environment**: Local verification ran without `SENTINEL_CLIENT_ID/SECRET`, `NEXT_PUBLIC_MAPBOX_TOKEN`, or `ANTHROPIC_API_KEY`. Sentinel-2 L2A statistical parsing and proxy security were verified via deterministic fixtures (`Phase 3 #11`, `TC-10`), while live WebGL Mapbox canvas rendering (`Figure 16`) and live Anthropic streaming require authorized tokens configured in the Vercel Preview/Production environment.
5. **Vercel Preview Deployment Protection**: The GitHub/Vercel Preview Deployment for SHA `f9d11ba` (`https://i-cikx9b1fm-kabalains-projects.vercel.app`) is protected by Vercel SSO (`HTTP 302`), preventing anonymous external probing; full authenticated walkthrough on the hosted preview requires project-owner sign-in, and the Phase 7 `alerts-db.ts` UTC+2 fix will deploy to Preview once the owner pushes `feature/phase-7-final-verification`.
6. **Non-Commercial External API License**: Open-Meteo APIs are licensed CC BY 4.0 (non-commercial); any future operational REMA institutional deployment would require verifying commercial/institutional API terms or substituting Meteo Rwanda / WMO operational feeds.
7. **Historical Git Exposure Residual Risk**: Although `data/alerts.json`, `data/audit-logs.json`, and `data/subscriptions.json` were removed from Git tracking in Phase 2, older commits (`08198ddb` and prior) still contain historical snapshots; owner credential rotation and any history rewrite remain separate governance decisions (documented in `docs/phase-2-rema-alignment.md`).

---

## 15. Repository and Deployment Commit Identifiers

| Milestone | Branch | Commit SHA | Status |
|---|---|---|---|
| Phase 1 Baseline (Production `main`) | `main` (`origin/main`) | `08198ddb3d10cc37e0543dbbdb80a4dbfad430be` | **Untouched** (`https://i-sii.vercel.app/` not modified) |
| Phase 2: REMA Alignment & Security | `feature/rema-alignment` | `6349aba` | Committed & pushed |
| Phase 3: Environmental Data & Current Assessment | `feature/phase-3-environmental-assessment` | `f5b1194` | Committed & pushed |
| Phase 4: Predictive Flood & Drought Workflows | `feature/phase-4-predictive-risk-analysis` | `2b8884c` | Committed & pushed |
| Phase 5: GIS, Dashboards, Reporting & AI Grounding | `feature/phase-5-gis-dashboards-reporting` | `56c43ea` | Committed & pushed |
| Phase 6: Notifications Governance, RBAC & PostgreSQL | `feature/phase-6-notifications-roles-db` | `f9d11ba8a2f509c169d225c4b0226fb6c0240df7` | Committed & pushed; **Authorized Vercel Preview Deployed** |
| **Authorized Vercel Preview Deployment** | `feature/phase-6-notifications-roles-db` | `f9d11ba8a2f509c169d225c4b0226fb6c0240df7` | GitHub Deployment ID **`8314938309`** (`state: success`, `2026-12-05T20:00:05Z`), Vercel Build **`G6cNSDtHvTKvv9stERFAGNxd5viM`**, URL `https://i-cikx9b1fm-kabalains-projects.vercel.app` (protected by Vercel Deployment Protection `HTTP 302`) |
| Phase 7: Comprehensive Verification & UTC+2 Date Fix | `feature/phase-7-final-verification` | *(Uncommitted — awaiting user approval to commit)* | Local production build verified (`41/41` routes, `15/15` E2E, `37/37` Phase 2, `29/29` Phases 3–6) |

---

## 16. Thesis-to-System Traceability Matrix

| Thesis Req | Primary Code Modules | Database Table(s) | Test Case(s) | Thesis Chapter / Figure / Table |
|---|---|---|---|---|
| **FR01** | `api/auth/signup`, `api/admin/users`, `scripts/provision-admin.mjs` | `users`, `audit_logs` | `TC-01`, `TC-03`, Phase 2 #15–17 | Ch. 3 Fig 2, 4, 7, 10; Table 2 |
| **FR02** | `lib/auth/{login,session,password}.ts`, `api/auth/*` | `users`, `auth_sessions`, `security_rate_limits` | `TC-02`, `TC-15`, Phase 2 #18–24, #36–37 | Ch. 3 Fig 4, 7, 10, 11 |
| **FR03** | `lib/auth/permissions.ts`, `api/admin/*`, `components/auth-guard.tsx` | `users`, `system_settings`, `audit_logs` | `TC-04`, `TC-05`, Phase 6 #1, #4 | Ch. 3 Fig 2, 3, 11; Table 2 |
| **FR04** | `lib/data/{current-assessment,terrain-context,forecast-inputs}.ts`, `lib/server/spectral-context.ts`, `api/proxy/*` | `environmental_analyses`, `system_settings` | `TC-06`, `TC-07`, `TC-10`, Phase 3 #1–14 | Ch. 3 Fig 4, 7, 11; Ch. 4 Fig 14, 17 |
| **FR05** | `lib/data/current-assessment.ts`, `lib/server/location-assessment.ts`, `api/assessments/current` | `environmental_analyses` (`assessment`) | `TC-07`, Phase 3 #1–14 | Ch. 3 Fig 5, 8, 10; Table 3, 4; Ch. 4 Fig 12, 15 |
| **FR06** | `lib/data/predictive-workflows.ts`, `lib/server/location-prediction.ts`, `api/predictions` | `environmental_analyses` (`prediction`) | `TC-08`, Phase 4 #1–6 + Eval Script | Ch. 3 Fig 5, 8, 10; Table 4; Ch. 4 Prediction & Eval |
| **FR07** | `(routes)/map/*`, `lib/data/{map-layers,rwanda-districts}.ts`, `api/boundaries/districts` | *(Static GeoJSON + Analyses)* | `TC-06`, Phase 5 #1–3 | Ch. 3 Fig 5, 8, 11; Ch. 4 Fig 16 |
| **FR08** | `lib/alerts/{alert-engine,notification-workflow}.ts`, `api/alerts`, `api/notifications/*`, `lib/email/*` | `risk_alerts`, `subscriptions`, `notification_deliveries` | `TC-09`, Phase 6 #2–3 | Ch. 3 Fig 6, 9, 10; Tables 5, 6 |
| **FR09** | `(routes)/insights/*`, `lib/reports/export-report.ts`, `components/{risk-comparison-card,download-report-button}.tsx` | `environmental_analyses`, `risk_alerts` | `TC-11`, Phase 5 #3–4 | Ch. 3 Fig 6, 9; Ch. 4 Fig 15 |
| **FR10** | `lib/ai/{config,tools}.ts`, `lib/context/{location-resolver,prompt-builder}.ts`, `api/chat` | `environmental_analyses` | `TC-07`, `TC-08`, Phase 5 #5 | Ch. 3 Fig 5, 11; Ch. 4 Fig 15, 17 |
| **NFR11–20** | Full stack (`session.ts`, `provider-request.ts`, `postgres.ts`, Tailwind responsive UI) | All 9 tables | `TC-10`–`TC-15`, Chrome + Edge shots, `npm audit`, `tsc`, `eslint` | Ch. 4 Software Testing & Hardware/Software Reqs; Ch. 5 |

---

## 17. Thesis Reconciliation Guide (`REMAISIThesisUpdated.docx`)

Use this section verbatim when finalizing Chapters 3, 4, and 5, the abstract, figures, tables, and technical references. **Do not rewrite Figure 1.**

### 17.1 Figure 1 — Current System Model *(DO NOT MODIFY)*
- **Status**: **Preserve unchanged.** Figure 1 depicts REMA's conceptual existing (AS-IS) environmental vulnerability assessment context from REMA (2018); it must not be altered merely because the proposed ISI App implementation differs.

### 17.2 Table 1 — Use Case Tools Description *(Review for UML Consistency)*
- **Status**: **Consistent; minor clarity note.** Table 1 in `REMAISIThesisUpdated.docx` defines standard UML 2.x Use Case symbols (*Actor*, *Subject Boundary*, *Include*, *Extend*, *Generalization*, *Association*). All symbols remain consistent with the updated Figure 2 below. Ensure arrow directions in Figure 2 strictly match Table 1 (`<<include>>` arrow from base use case to included use case, e.g., `Approve Notification ──> Authenticate Session`; `<<extend>>` from extending use case to base use case).

### 17.3 Figure 2 — Use Case Diagram
- **Required Corrections**:
  1. Keep the three human actors (**Public User**, **Analyst**, **Administrator**) and place external providers (**NASA POWER**, **Open-Meteo**, **Sentinel Hub**, **SMTP Mail Service**) as secondary rectangle actors on the right outside the system boundary.
  2. **Public User** use cases: *Register/Log In (Password + OTP)*, *View Interactive Risk Map & ADM2 Boundaries*, *View Current Assessment & Experimental Predictions*, *View Analyst-Approved Indicative Advisories*, *Manage Own Email Notification Subscription*, *Ask Grounded AI Assistant*. (Remove any implication that Public accesses the Analyst Insights Dashboard or creates persistent alerts.)
  3. **Analyst** use cases: All Public viewing plus *Access Insights Dashboard*, *Run Current Hazard Assessment & 7d/30d Predictions*, *Compare Current vs Future Risk*, *Review, Approve/Reject & Publish Indicative Alerts*, *Export Analytical Reports (PDF/HTML, CSV, JSON)*. Show Analyst registration as requiring Admin approval.
  4. **Administrator** use cases: *Log In (Provisioned Admin)*, *Approve/Reject Analyst Accounts*, *Toggle Public ↔ Analyst Roles*, *Configure Alert Thresholds, Lag Limits, Radius & Authorized Data Sources*, *Delete Recorded Alerts*, *View Audit Logs & Subscription Statistics*.

### 17.4 Figure 3 — Class Diagram
- **Required Corrections**:
  1. Replace generic conceptual MySQL-style classes with the verified domain classes matching PostgreSQL: `User` (`UUID id`, `role: public_user | analyst | admin`, `approvalStatus`, `organization`), `AuthSession` (`tokenHash`, `otpHash`, `attempts`, `expiresAt`), `EnvironmentalAnalysis` (`analysisType: assessment | prediction`, `hazardType`, `method`, `observedFrom/To`, `horizonDays`, `targetFrom/To`, `targetAt`, `score`, `classification`, `sourceSummary`, `contributingFactors`, `limitations`), `RiskAlert` (`analysisId`, `reviewStatus: pending_review | approved | rejected | published`, `dedupeKey`, `reviewedBy`, `reviewNotes`, `publishedAt`), `Subscription` (`userId`, `coordinates`, `district`, `preferences`, `isActive`, `unsubscribeToken`), `NotificationDelivery` (`alertId`, `subscriptionId`, `channel`, `status`, `dedupeKey`, `approvedBy`, `errorMessage`), `SystemSetting` (`thresholds`, `maxDataLagDays`, `notificationRadiusKm`, `authorizedDataSources`), and `AuditLog`.
  2. Update methods to match actual services (`evaluateCurrentScreen()`, `predictFlood7d()`, `predictDrought30d()`, `evaluateRiskAlerts()`, `reviewAlert()`, `deliverApprovedAlertNotifications()`, `buildReportHTML/CSV/JSON()`).

### 17.5 Figures 4–6 — Sequence Diagrams
- **Figure 4 (Login and Data Ingestion)**:
  - Update authentication sequence to show **two-step password + 6-digit single-use email OTP challenge** (`POST /api/auth/login` → SMTP OTP → `POST /api/auth/otp/verify` → `auth_sessions` cookie `HttpOnly; SameSite=Lax; Secure`), with separate Admin direct login (`POST /api/auth/admin/login`).
  - Show server-side provider retrieval (`NASA POWER`, `Open-Meteo Elevation`, `Sentinel Hub Statistical API`), validation (`units`, `-999` fill values, `<=10d` freshness, Rwanda ADM2 bounds), explicit `Unavailable` branch when incomplete/stale, and persistence to PostgreSQL `environmental_analyses`.
- **Figure 5 (Risk Assessment, Prediction and Geospatial Visualization)**:
  - Split the analytical call explicitly into two distinct server endpoints: `GET /api/assessments/current` (`ISI-hazard-screen-v1`, persisted with `analysis_type='assessment'`) and `GET /api/predictions` (`ISI-flood-predict-7d-v1` [7d] + `ISI-drought-predict-30d-v1` [30d], persisted with `analysis_type='prediction'` and `target_at`).
  - Include `GET /api/boundaries/districts` (30 Rwanda ADM2 polygons + dated REMA 2018 Table 3.12 baseline) and show separate rendering of Current Assessment, Experimental Future Prediction, Current-vs-Future Comparison, and REMA 2018 Context.
- **Figure 6 (Alert Generation, Notification and Reporting)**:
  - Show the exact implemented governance sequence: `POST /api/alerts` evaluates thresholds from `system_settings` → inserts deduplicated `risk_alerts (pending_review)` → Analyst reviews via `/insights` or `/admin` → `POST /api/alerts (approve)` updates `risk_alerts` + logs `audit_logs` → `POST /api/alerts (publish)` or `POST /api/notifications/send (CRON_SECRET)` checks freshness + subscriber eligibility/dedupe → sends indicative email (with Meteo Rwanda disclaimer) → inserts `notification_deliveries` → marks `published`.
  - Show independent multi-format report generation (`PDF/HTML`, `CSV`, `JSON`) directly from verified assessment/prediction objects without requiring an active alert.

### 17.6 Figures 7–9 — Activity Diagrams
- **Figure 7 (Login and Data Ingestion)**: Add decision diamonds for *Account Approved?* (blocks pending Analysts with `403`), *Valid 6-Digit OTP & <=5 Attempts?*, *Point Inside Rwanda ADM2?*, and *Data Fresh (<=10 days) & Complete?* (routes failures to explicit `Unavailable` status rather than default `0`).
- **Figure 8 (Risk Assessment, Prediction and Geospatial Visualization)**: Add explicit parallel/branching paths for **Current Assessment** (`ISI-hazard-screen-v1`), **Short-Term 7-Day Flood Prediction** (`ISI-flood-predict-7d-v1`), and **Medium-Term 30-Day Drought Prediction** (`ISI-drought-predict-30d-v1`), plus separate overlay of dated REMA (2018) vulnerability context.
- **Figure 9 (Alert Generation, Notification and Reporting)**: Add explicit decision gates for *Exceeds Admin Threshold?*, *Duplicate `dedupe_key`?*, *Authorized Analyst Approved?*, *Still Fresh (`<=maxDataLagDays` / target not expired)?*, and *Subscriber Verified, In Radius & Cadence Eligible?*, recording `sent`/`failed`/`skipped_*` in `notification_deliveries`. Keep *Export Analytical Report* as an independent branch.

### 17.7 Figure 10 — Database Schema Diagram & Tables 2–6 — Data Dictionary
- **Engine Correction**: Replace all references to MySQL / `INT` / `DATETIME` / `ENUM` in Figure 10 and Tables 2–6 with verified **PostgreSQL 17** physical types (`UUID`, `BIGSERIAL`, `TIMESTAMPTZ`, `DATE`, `DOUBLE PRECISION`, `JSONB`, `VARCHAR` with `CHECK` constraints).
- **Specific Table-by-Table Corrections**:
  - **Table 2 (`users`)**: `id UUID PK` (not `user_id INT`), `UNIQUE(email, role)`, `role IN ('public_user','analyst','admin')`, `organization`, `approval_status IN ('pending','approved','rejected')` (replacing `region` and `status`), plus document supporting `auth_sessions` and `security_rate_limits`.
  - **Table 3 (`environmental_data`) & Table 4 (`risk_predictions`)**: Explain that in the physical PostgreSQL implementation both logical entities are cleanly unified in **`environmental_analyses`** using `analysis_type IN ('assessment','prediction')`, `hazard_type IN ('flood','drought','combined')`, `observed_from/to`, `horizon_days`, `target_from/to`, **`target_at TIMESTAMPTZ`**, `score`, `classification`, `source_summary`, `contributing_factors JSONB`, `limitations JSONB`, `created_by UUID FK`, and `payload JSONB`.
  - **Table 5 (`alerts` → `risk_alerts`)**: `id VARCHAR(100) PK` (`alert_<uuid>`), `analysis_id BIGINT FK → environmental_analyses`, `review_status IN ('pending_review','approved','rejected','published')`, `reviewed_by UUID FK → users`, `review_notes`, `data_freshness_as_of DATE`, `dedupe_key VARCHAR(160) UNIQUE`, `published_at TIMESTAMPTZ`.
  - **Table 6 (`notifications` → `notification_deliveries` + `subscriptions`)**: Document both `subscriptions` (subscriber preferences, coordinates, `is_active`, `verified_at`, `unsubscribe_token`) and `notification_deliveries` (`alert_id FK ON DELETE CASCADE`, `subscription_id FK`, `channel`, `status IN ('pending','sent','failed','skipped_duplicate','skipped_ineligible')`, `dedupe_key UNIQUE`, `approved_by FK`, `error_message`, `attempted_at`, `delivered_at`). Note `read_at` is not implemented (email delivery does not track opens).
  - **Additional Governance Tables**: Add brief note or annex entries for `system_settings` and `audit_logs`.

### 17.8 Figure 11 — System Architecture Diagram
- **Required Corrections**:
  1. Show exact verified stack: **Next.js 15.5.29 / React 19 Browser UI** (Mapbox GL JS, Recharts, TanStack Query, Zustand) ↔ **Next.js Server API Layer (25 routes)** with explicit `Auth/RBAC Guard`, `Current Assessment Engine`, `Predictive Engine (7d Flood / 30d Drought)`, `Alert Governance & Delivery Engine`, `Report Exporter`, `Grounded AI Tool Router`, and `Credential-Protected Provider Proxies`.
  2. Show **PostgreSQL 17** as the primary relational store (with optional authenticated Google Apps Script adapter noted as fallback) and **Nodemailer/SMTP** for OTP & indicative advisory email delivery.
  3. Show actual active external providers (**NASA POWER**, **Open-Meteo Elevation/Forecast/GloFAS/SEAS5**, **Sentinel Hub L2A**, **NASA GIBS**, **Mapbox**, **Anthropic Claude API**) and mark **CHIRPS** and **OpenTopography** as non-active/candidate.

### 17.9 Figures 12–17 — Application Screenshots & Chapters 4–5 / Abstract Updates
- Replace legacy prototype screenshots **Figures 12–17** using the verified Phase 7 captures in Section 12 (updating Figure 16's title from *"Geospatial Sector Office Map Module"* to *"Interactive GIS Climate Risk Map Module"* and optionally recapturing Figure 16 from the owner's authenticated Vercel Preview with `NEXT_PUBLIC_MAPBOX_TOKEN` enabled so Mapbox basemap tiles appear alongside the verified ADM2 overlays).
- **Chapter 4**: Replace provisional/untested statements with Section 6–8 equations & chronological evaluation tables, Section 9 PostgreSQL schema, and Section 11 software test tables (keeping software testing strictly separate from predictive model evaluation). Update **OpenTopography** text to explain that point terrain uses **Open-Meteo Elevation API (Copernicus DEM GLO-90, ~90 m)** while OpenTopography GeoTIFF decoding is disabled.
- **Chapter 5 & Abstract**: Report verified outcomes accurately (working REMA-aligned academic decision-support platform, positive chronological baseline skill on 7d flood and 30d/60d drought screens, mandatory Analyst approval for indicative notifications, server-enforced 3-role RBAC, 9-table PostgreSQL persistence, 0 dependency vulnerabilities) while preserving all honest limitations from Section 14 and keeping institutional benefits framed as evaluated research capabilities rather than REMA operational deployment claims.
- **Technical References**: Add accurate references for **NASA POWER** (MERRA-2/GEOS-IT), **Open-Meteo** & **Copernicus DEM GLO-90 / GloFAS v4 / ECMWF SEAS5**, **geoBoundaries (Runfola et al., 2020)**, **REMA (2018)** *Assessment of Climate Change Vulnerability in Rwanda* (Table 3.12), **PostgreSQL 17**, **Next.js 15**, **Mapbox GL JS 3**, **Sentinel Hub API**, and **Nodemailer**.
