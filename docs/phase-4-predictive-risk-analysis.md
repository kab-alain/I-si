# Phase 4 implementation report: Predictive environmental risk analysis

**Climate Risk Prediction and Visualization Platform (ISI App)**
Rwanda Environment Management Authority (REMA) case study · 5 December 2026

Local branch `feature/phase-4-predictive-risk-analysis` · Branched from Phase 3 commit `f5b1194`

## Executive summary

Phase 4 implements and chronologically evaluates two distinct, hazard-specific predictive workflows aligned with **FR06**, **FR10**, revised **Chapter 3** system design, **Chapter 4** prediction methodology, and questionnaire response **Q8**:

1. **Short-term 7-day Flood Hazard Prediction (`ISI-flood-predict-7d-v1`)** — horizon `Days +1 to +7`, combining operational Open-Meteo NWP precipitation forecasts, antecedent 7-day NASA POWER rainfall wetness, and 1991–2020 climatology (with separate contextual Copernicus GloFAS v4 river discharge, Copernicus DEM GLO-90 point terrain, and Sentinel-2 L2A optical indices).
2. **Medium-term 30-day Drought Hazard Prediction (`ISI-drought-predict-30d-v1`)** — horizon `Days +1 to +30` (strictly future) paired with a companion 60-day cumulative drought trajectory ending Day `+30`, combining antecedent 30-day NASA POWER drought state, short-range 7-day NWP rainfall deficit, thermal anomaly stress, and 1991–2020 seasonal rainfall (with separate contextual Days `+8..+15` NWP rain/ET0/soil moisture, ECMWF SEAS5 51-member Days `+17..+30` ensemble, and Sentinel-2 L2A canopy moisture).

Artificial confidence formulas, synthetic sine/cosine fallback series, unsupported event probabilities, and arbitrary horizon multipliers (`baseScore * 0.9 / 0.8`) were removed from active and compatibility prediction modules without deleting existing predictive files. Both workflows were evaluated strictly chronologically with zero future-data leakage against **Seasonal Climatology** and **Persistence** baselines across all five provinces of Rwanda, and both are transparently labelled **Experimental · Chronologically Evaluated** in the API, UI, alerts, database schema, AI tools, and CSV/PDF reports.

---

## Distinct predictive workflow specifications (Items 1–10)

### Workflow 1: Short-term flood hazard prediction (`ISI-flood-predict-7d-v1`)

| # | Requirement | Implemented Specification |
|---|---|---|
| 1 | **Environmental outcome predicted** | Forward 7-day rainfall-driven flood hazard screening score (`0–1`) matching `ISI-hazard-screen-v1` on target window `[Day +1 .. Day +7]`, plus moderate/high trigger exceedance (`>= 0.40` / `>= 0.65`). |
| 2 | **Geographical area & spatial resolution** | Rwanda (30 ADM2 districts). Calibrated & verified at NASA POWER `0.5° × 0.625°` (~55 × 69 km) scale and cross-checked at ERA5 `~11–25 km` scale; inputs span ~11–25 km (Open-Meteo NWP), ~55 × 69 km (NASA POWER), ~5 km (GloFAS v4 context), ~90 m (Copernicus DEM context), and ~20 m (Sentinel-2 L2A context). |
| 3 | **Input variables & data sources** | **Required calibrated predictors**: Open-Meteo Forecast API Days `+1..+7` `precipitation_sum` (`mm/day`); NASA POWER antecedent 7-day `PRECTOTCORR` (`mm/day`, `<=10`-day lag); NASA POWER 1991–2020 monthly `PRECTOTCORR` climatology. **Supplementary context**: Open-Meteo Flood API (Copernicus GloFAS v4 `river_discharge_mean`, `m³/s`), Open-Meteo Elevation (Copernicus DEM GLO-90 elevation & slope), Sentinel Hub Statistical API (Sentinel-2 L2A NDVI/NDMI). |
| 4 | **Historical reference periods** | Seasonal normal: `1991–2020` (NASA POWER MERRA-2 monthly climatology). Model calibration: `2024-03-15` to `2025-06-30` ($n = 2,365$ station-days across 5 provinces) using exact lead-day `1..7` archived runs from Open-Meteo Previous Runs API. |
| 5 | **Prediction generation time** | Recorded as ISO 8601 UTC timestamp `generatedAt` on every API, UI, alert, database, and exported report record. |
| 6 | **Future target & horizon** | **7 days** (`targetWindow: [issuedDate + 1d .. issuedDate + 7d]`). Chosen because quantitative precipitation forecast (QPF) skill in East African convective regimes degrades rapidly beyond 7–10 days. |
| 7 | **Calculation / modeling methodology** | L2-regularized (Ridge, $\lambda=10$) linear regression fitted strictly on the chronological training period:<br>$\hat{y}_{\text{flood},7\text{d}} = \operatorname{clamp}_{[0,1]}\!\left(0.002 + 0.057\cdot\operatorname{clamp}_{[0,1]}\!\left(\tfrac{F_{\text{peak}}}{50}\right) + 0.414\cdot\operatorname{clamp}_{[0,1]}\!\left(\tfrac{F_{7\text{d}}}{100}\right) + 0.106\cdot\operatorname{clamp}_{[0,1]}\!\left(\tfrac{A_{7\text{d}}}{100}\right) + 0.391\cdot\operatorname{clamp}_{[0,1]}\!\left(\tfrac{\text{Clim}_{7\text{d}}}{100}\right)\right)$.<br>Returns `null` (`unavailable`) if any required predictor is missing or stale (>10d lag). |
| 8 | **Output score & classification** | Score `0–1` (`null` if unavailable). Classification: `low` (`< 0.40`), `moderate` (`0.40–0.64`), `high` (`>= 0.65`), `unavailable` (`null`). Status: `experimental_evaluated` or `unavailable`. Includes daily 7-day NWP vs climatology rainfall breakdown (`mm/day`). |
| 9 | **Contributing environmental factors** | Reports itemized calibrated contributions (`F_7d`, `Clim_7d`, `A_7d`, `F_peak`) with measured units, source, and direction, plus clearly separated contextual factors (GloFAS river discharge ratio, local DEM slope/elevation, Sentinel-2 NDVI/NDMI). |
| 10 | **Evaluation methodology & limitations** | Strictly chronological held-out test (`2025-07-08` to `2026-11-17`, $n = 2,490$, preceded by a 7-day buffer gap `2025-07-01..2025-07-07` to prevent target overlap). Antecedent NASA POWER inputs observe a realistic 3-day NRT lag (`[t0-9..t0-3]`). Compared against Seasonal Climatology and Persistence baselines. See full results & limitations below. |

### Workflow 2: Medium-term drought hazard prediction (`ISI-drought-predict-30d-v1`)

| # | Requirement | Implemented Specification |
|---|---|---|
| 1 | **Environmental outcome predicted** | Primary: **strictly-future 30-day meteorological drought screening score** (`0–1`) on `[Day +1 .. Day +30]` (zero overlap with observed past). Companion: **60-day cumulative drought trajectory** ending Day `+30` (`[Day -29 .. Day +30]`, representing 2-month cumulative water deficit). |
| 2 | **Geographical area & spatial resolution** | Rwanda (30 ADM2 districts). Verified at NASA POWER `0.5° × 0.625°` (~55 × 69 km) scale; integrates ~11–25 km Open-Meteo NWP, ~0.4° (~36–40 km) ECMWF SEAS5 ensemble context, and ~20 m Sentinel-2 L2A canopy moisture context. |
| 3 | **Input variables & data sources** | **Required calibrated predictors**: Antecedent 30-day NASA POWER drought screen (`PRECTOTCORR`, `T2M` vs 1991–2020 climatology, `<=10`-day lag); Open-Meteo Forecast API Days `+1..+7` `precipitation_sum` and `temperature_2m_mean`; NASA POWER 1991–2020 monthly rainfall & temperature climatologies. **Supplementary context**: Open-Meteo Days `+8..+15` rainfall, FAO ET0 (`mm/day`), modelled `0–1 cm` soil moisture (`m³/m³`); Open-Meteo Seasonal API (ECMWF SEAS5 51-member ensemble median & IQR for Days `+17..+30`); Sentinel-2 L2A NDVI/NDMI. |
| 4 | **Historical reference periods** | Seasonal normal: `1991–2020` (NASA POWER MERRA-2 monthly normals). Model calibration: `2024-03-15` to `2025-05-31` ($n = 2,215$ station-days across 5 provinces) using exact lead-day `1..7` Open-Meteo Previous Runs + NASA POWER (also cross-evaluated on 11-year 2015–2026 POWER series without NWP to confirm why NWP short-range forcing is required). |
| 5 | **Prediction generation time** | ISO 8601 UTC `generatedAt` timestamp persisted across API, UI, alerts, database schema, and exported reports. |
| 6 | **Future target & horizon** | **30 days** (`targetWindow: [issuedDate + 1d .. issuedDate + 30d]`), distinct from flood's 7-day horizon because meteorological drought accumulates over multi-week rainfall deficits and sustained evaporative demand. Companion cumulative window: `[issuedDate - 29d .. issuedDate + 30d]`. |
| 7 | **Calculation / modeling methodology** | L2-regularized (Ridge, $\lambda=20$) linear regression fitted strictly on the chronological training split:<br>Strictly-future 30-day:<br>$\hat{y}_{\text{drought},30\text{d}} = \operatorname{clamp}_{[0,1]}\!\left(0.292 + 0.053\cdot D_{\text{ant},30} + 0.247\cdot f_{\text{def},7} + 0.034\cdot T_{\text{stress}} - 0.243\cdot\tfrac{\text{Clim}_{30\text{d}}}{150}\right)$<br>Cumulative 60-day at Day `+30`:<br>$\hat{y}_{\text{drought},60\text{d}} = \operatorname{clamp}_{[0,1]}\!\left(0.248 + 0.389\cdot D_{\text{ant},30} + 0.115\cdot f_{\text{def},7} + 0.018\cdot T_{\text{stress}} - 0.129\cdot\tfrac{\text{Clim}_{60\text{d}}}{150}\right)$<br>where $f_{\text{def},7} = \operatorname{clamp}_{[0,1]}(1 - F_{7\text{d}} / \text{Clim}_{7\text{d}})$ and $T_{\text{stress}} = \operatorname{clamp}_{[0,1]}(\max(\Delta T_{\text{ant},30}, \Delta T_{\text{nwp},7}) / 3)$. |
| 8 | **Output score & classification** | Strictly-future 30-day `score` (`0–1` | `null`) and `cumulative60dScore` (`0–1` | `null`). Classification: `low` (`< 0.40`), `moderate` (`0.40–0.64`), `high` (`>= 0.65`), `unavailable` (`null`). Status: `experimental_evaluated` or `unavailable`. |
| 9 | **Contributing environmental factors** | Reports itemized calibrated predictors (`fDef7`, target 30d seasonal regime, antecedent 30d drought, thermal stress) plus separate uncalibrated supplementary context (Days `+8..+15` NWP rain/ET0/soil moisture, ECMWF SEAS5 Days `+17..+30` ensemble spread, Sentinel-2 NDVI/NDMI). |
| 10 | **Evaluation methodology & limitations** | Strictly chronological held-out test (`2025-07-02` to `2026-10-25`, $n = 2,405$, preceded by a 31-day buffer gap `2025-06-01..2025-07-01` preventing any target overlap). Respects 3-day NASA POWER NRT latency (`[t0-32..t0-3]`). Compared against Seasonal Climatology and Persistence baselines. |

---

## Chronological evaluation results (zero future-data leakage)

Reproducible via `scripts/evaluate-phase4-predictions.mjs` across 5 representative Rwanda districts (one per province): **Nyarugenge (Kigali City)**, **Huye (Southern)**, **Rubavu (Western)**, **Musanze (Northern)**, and **Nyagatare (Eastern)**. Exact historical lead-day `1..7` operational NWP runs were reconstructed from `previous-runs-api.open-meteo.com`, and antecedent NASA POWER observations were lagged by 3 days to mirror real-time availability.

### 1. Short-term 7-day flood prediction (`2025-07-08` to `2026-11-17`, $n = 2,490$, 7-day buffer)

| Ground Truth & Model | RMSE | MAE | Bias | Pearson $r$ | $SS_{\text{clim}}$ | $SS_{\text{pers}}$ | Trigger $\ge 0.40$ Prec / Rec / F1 / CSI |
|---|---:|---:|---:|---:|---:|---:|---:|
| **POWER truth — Climatology baseline** | 0.2251 | 0.1603 | +0.0354 | 0.2429 | 0.0000 | +0.1547 | 0.122 / 0.218 / 0.156 / 0.085 |
| **POWER truth — Persistence baseline** | 0.2448 | 0.1581 | −0.0077 | 0.2057 | −0.1830 | 0.0000 | 0.187 / 0.177 / 0.182 / 0.100 |
| **POWER truth — Raw Open-Meteo NWP** | 0.2069 | 0.1389 | +0.0381 | 0.4211 | +0.1553 | +0.2860 | 0.222 / 0.306 / 0.257 / 0.148 |
| **POWER truth — `ISI-flood-predict-7d-v1`** | **0.1883** | **0.1362** | +0.0510 | **0.4562** | **+0.2999** | **+0.4082** | **0.287 / 0.284 / 0.285 / 0.166** |
| **ERA5 truth — Climatology baseline** | 0.1479 | 0.1095 | −0.0173 | 0.5114 | 0.0000 | +0.2457 | 0.000 / 0.000 / 0.000 / 0.000 |
| **ERA5 truth — Persistence baseline** | 0.1703 | 0.1252 | −0.0039 | 0.4877 | −0.3257 | 0.0000 | 0.272 / 0.263 / 0.267 / 0.154 |
| **ERA5 truth — `ISI-flood-predict-7d-v1`** | **0.1154** | **0.0866** | +0.0263 | **0.7495** | **+0.3915** | **+0.5410** | **0.449 / 0.446 / 0.448 / 0.288** |

**Per-province held-out skill (`ISI-flood-predict-7d-v1`, POWER truth, $n = 498$ each):**
Nyarugenge (`RMSE 0.178`, $r=0.458$, $SS_{\text{clim}} +0.351$, $SS_{\text{pers}} +0.344$), Huye (`RMSE 0.202`, $r=0.454$, $SS_{\text{clim}} +0.286$, $SS_{\text{pers}} +0.308$), Rubavu (`RMSE 0.199`, $r=0.456$, $SS_{\text{clim}} +0.228$, $SS_{\text{pers}} +0.453$, F1 `0.354`), Musanze (`RMSE 0.196`, $r=0.467$, $SS_{\text{clim}} +0.253$, $SS_{\text{pers}} +0.471$, F1 `0.352`), Nyagatare (`RMSE 0.164`, $r=0.399$, $SS_{\text{clim}} +0.398$, $SS_{\text{pers}} +0.433$). Every province shows positive skill over both baselines.

### 2. Medium-term 30-day drought prediction (`2025-07-02` to `2026-10-25`, $n = 2,405$, 31-day buffer)

| Target & Model | RMSE | MAE | Bias | Pearson $r$ | $SS_{\text{clim}}$ | $SS_{\text{pers}}$ | Trigger $\ge 0.40$ Prec / Rec / F1 / CSI |
|---|---:|---:|---:|---:|---:|---:|---:|
| **Strictly-future 30d — Climatology baseline** | 0.2925 | 0.2501 | −0.0215 | 0.2971 | 0.0000 | +0.3933 | 0.604 / 0.717 / 0.656 / 0.488 |
| **Strictly-future 30d — Persistence baseline** | 0.3755 | 0.3031 | +0.0064 | 0.1201 | −0.6482 | 0.0000 | 0.352 / 0.373 / 0.362 / 0.221 |
| **Strictly-future 30d — `ISI-drought-predict-30d-v1`** | **0.2703** | **0.2188** | −0.0634 | **0.3925** | **+0.1459** | **+0.4818** | **0.554 / 0.345 / 0.425 / 0.270** |
| **Cumulative 60d at Day +30 — Climatology** | 0.2786 | 0.2286 | +0.0023 | 0.2419 | 0.0000 | −0.4901 | 0.552 / 0.659 / 0.601 / 0.430 |
| **Cumulative 60d at Day +30 — Persistence** | 0.2282 | 0.1633 | +0.0480 | 0.6544 | +0.3289 | 0.0000 | 0.554 / 0.696 / 0.617 / 0.446 |
| **Cumulative 60d at Day +30 — `ISI-drought-predict-30d-v1`** | **0.1897** | **0.1485** | −0.0179 | **0.6396** | **+0.5362** | **+0.3088** | **0.806 / 0.624 / 0.703 / 0.542** |

*Note on 11-year pure-antecedent ablation (`2015–2021` train / `2022–2026` test, $n = 8,640$, no NWP)*: Without NWP short-range forcing, antecedent NASA POWER rainfall alone achieved $SS_{\text{clim}} = -0.013$ on strictly-future 30-day drought (and pure persistence scored $-0.758$). Incorporating zero-leakage 7-day NWP rainfall deficit lifted strictly-future 30-day skill to $+0.146$ vs climatology and $+0.482$ vs persistence across all 5 provinces (Nyarugenge $+0.203$, Huye $+0.200$, Musanze $+0.124$, Nyagatare $+0.097$, Rubavu $+0.083$). Note also the honest trade-off: the Ridge model shrinks predictions toward the conditional mean, improving RMSE/MAE/$r$/precision over Climatology on strictly-future 30d while lowering binary recall at `0.40` (`0.345` vs Climatology's dry-season bulk recall `0.717`), whereas on the 60-day cumulative trajectory it beats both baselines on RMSE, MAE, Precision (`0.806`), F1 (`0.703`), and CSI (`0.542`).

---

## Distinction between assessments and future predictions

- **API boundary**: Current observations live at `/api/assessments/current` (`analysisType: 'assessment'`); experimental future workflows live at `/api/predictions` (`analysisType: 'prediction'`).
- **Database schema** (`src/lib/db/postgres.ts`): Non-destructive `environmental_analyses` table enforces `analysis_type IN ('assessment', 'prediction')`, `hazard_type`, `method`, `status`, `observed_from/to`, `horizon_days`, and `target_from/to`.
- **Alerts & audit logs** (`src/lib/types/alerts.ts`, `src/lib/alerts/alert-engine.ts`, `src/app/api/alerts/route.ts`, `src/components/alerts-management-panel.tsx`): Alert records and audit entries explicitly store `analysisType`, `method`, `horizonDays`, and `targetWindow` and render a distinct badge (`Current Assessment` vs `Future Prediction (7d)`).
- **CSV & PDF Reports** (`src/lib/reports/export-report.ts`): Structured into **Section 1 — Current Environmental Hazard Assessment (`analysisType: assessment`)** and **Section 2 — Experimental Future Risk Predictions (`analysisType: prediction`, 7-day flood & 30-day drought)**.
- **UI & AI tools**: `ClimateRiskPopup`, `RiskSummary`, `Insights`, and `src/lib/ai/tools.ts` (`predictFloodRisk` / `predictDroughtRisk` vs `assessFloodRisk` / `getDroughtRisk`) display assessment and prediction outputs in separate components/tools with explicit horizons, target dates, equations, evaluation metrics, and historical REMA 2018 separation.

---

## Explicit limitations

1. **Meteorological trigger vs physical flood hydraulics**: `ISI-flood-predict-7d-v1` predicts a coarse rainfall-driven flood hazard screen, not river bankfull overflow, urban drainage failure, flood depth, or inundation mapping. Even with GloFAS v4 (~5 km) river discharge shown as context, small Rwandan valleys and flash-flood catchments require local hydrological modeling.
2. **Modest discrete flood-trigger F1 on coarse grid**: While continuous 7-day rainfall skill is strong ($r = 0.750$ vs ERA5, $r = 0.456$ vs POWER), discrete exceedance F1 at `>= 0.40` is `0.285` (POWER) / `0.448` (ERA5) because global NWP smooths localized highland convective extremes.
3. **Sub-seasonal predictability ceiling for 30-day drought**: Strictly-future 30-day rainfall predictability in East Africa beyond Days 7–10 is inherently limited ($SS_{\text{clim}} = +0.146$, $r = 0.393$). ECMWF SEAS5 ensemble values (Days `+17..+30`) and Sentinel-2 optical indices are presented as supplementary context because historical SEAS5 reforecasts and gap-free Sentinel-2 series were not part of the 2024–2026 calibration archive.
4. **No gauge-level validation**: Ground truth relies on NASA POWER (`0.5° × 0.625°`) and ERA5 (`~11–25 km`) gridded products rather than Meteo Rwanda rain-gauge stations or verified disaster-impact logs.
5. **Experimental status & institutional scope**: Both workflows are academic ISI research models, not REMA operational systems or official Meteo Rwanda forecasts/warnings.

---

## Verification evidence

Environment: Windows · Node.js `v22.18.0` · Next.js `15.5.29` (Turbopack).

| Check | Result |
|---|---|
| `npx tsc --noEmit --incremental false` | **Passed** (`exit 0`, 0 errors) |
| `npm run lint` | **Passed** (`exit 0`, 0 errors, 8 pre-existing warnings) |
| `node --test tests/phase4-predictive-analysis.mjs` | **6 / 6 test groups passed** (`exit 0`, 289 ms, zero network calls) |
| `node --test tests/phase3-environmental-assessment.mjs` | **14 / 14 passed** (`exit 0`, 644 ms, zero regressions) |
| `node tests/phase2-apps-script.mjs` | **Passed** (`exit 0`) |
| `node scripts/evaluate-phase4-predictions.mjs --cache ...` | **Passed** (`exit 0`, reproduces `prediction-evaluation-summary.json`) |
| `npm run build` | **Passed** (`exit 0`, 39/39 routes compiled including `/api/predictions`) |

---

## Thesis implications (`REMAISIThesisUpdated.docx`)

- **FR06 & FR10 (Chapter 3)**: Document two distinct predictive pipelines (`/api/predictions`) with separate horizons—7-day short-term flood (`ISI-flood-predict-7d-v1`) and 30-day medium-term drought (`ISI-drought-predict-30d-v1` + 60-day cumulative trajectory)—and update Figure 10 / database tables to reflect the `environmental_analyses` schema separating `assessment` and `prediction` records.
- **Chapter 4 (Prediction Methodology & Evaluation)**: Replace generic ML/heuristic claims with the transparent L2-regularized linear equations, anti-leakage chronological train/buffer/test protocol (`2024-03–2025-06` train, 7d/31d buffers, `2025-07–2026-11` test across 5 provinces), and the exact baseline comparison tables against Seasonal Climatology and Persistence.
- **Questionnaire Q8 & Chapter 5 (Discussion & Limitations)**: Note that predictive outputs support REMA research and adaptation planning as clearly labelled experimental screens with quantified error bounds rather than unverified probabilities or operational warnings; recommend future integration of Meteo Rwanda gauge data, CHIRPS/CHIRPS-GEFS, and historical ECMWF SEAS5 reforecasts.

---

## Modified and added file inventory

### New files (Phase 4)
- `docs/phase-4-predictive-risk-analysis.md`
- `scripts/evaluate-phase4-predictions.mjs`
- `src/app/api/predictions/route.ts`
- `src/components/future-predictions-card.tsx`
- `src/hooks/use-location-predictions.ts`
- `src/lib/data/forecast-inputs.ts`
- `src/lib/data/prediction-evaluation-summary.json`
- `src/lib/data/predictive-workflows.ts`
- `src/lib/server/location-prediction.ts`
- `tests/phase4-predictive-analysis.mjs`

### Modified files (Phase 4)
- `README.md`
- `src/app/(routes)/insights/page.tsx`
- `src/app/(routes)/map/components/risk-summary.tsx`
- `src/app/(routes)/references/page.tsx`
- `src/app/api/alerts/route.ts`
- `src/components/ClimateRiskPopup.tsx`
- `src/components/alerts-management-panel.tsx`
- `src/components/current-assessment-card.tsx`
- `src/hooks/use-early-warning-alerts.ts`
- `src/lib/ai/tools.ts`
- `src/lib/alerts/alert-engine.ts`
- `src/lib/data/climate-prediction-30d.ts`
- `src/lib/data/current-assessment.ts`
- `src/lib/data/flood-prediction.ts`
- `src/lib/db/postgres.ts`
- `src/lib/reports/export-report.ts`
- `src/lib/types/alerts.ts`
