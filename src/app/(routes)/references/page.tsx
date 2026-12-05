import { Navigation } from '@/components/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Database, BookOpen, Link as LinkIcon, FileText } from 'lucide-react';

export default function ReferencesPage() {
  return (
    <div className="min-h-screen bg-background">
      <Navigation />

      <div className="container mx-auto px-4 py-8">
        <div className="max-w-4xl mx-auto space-y-6">
          <div className="text-center space-y-3">
            <h1 className="text-4xl font-bold">References</h1>
            <p className="text-lg text-muted-foreground">
              Sources, data licenses, screening methods and limitations for the REMA environmental decision-support case study.
            </p>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Database className="h-5 w-5" />
                Active Environmental Data Sources
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-4">
                <div>
                  <h3 className="font-semibold text-base">NASA POWER (Daily &amp; 1991–2020 Climatology)</h3>
                  <p className="text-sm text-muted-foreground">
                    Daily precipitation (<code>PRECTOTCORR</code>, mm/day) and 2 m air temperature (<code>T2M</code>, °C) on Local Solar Time (LST) days, paired with 1991–2020 MERRA-2 monthly climatologies. Native meteorological grid: 0.5° latitude × 0.625° longitude (~55 × 69 km), typically ~2–5 days behind real time via GEOS-IT/MERRA-2.
                  </p>
                  <a
                    href="https://power.larc.nasa.gov/docs/methodology/data/sources_meteorology/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm text-primary hover:underline flex items-center gap-1 mt-1"
                  >
                    <LinkIcon className="h-3 w-3" />
                    power.larc.nasa.gov
                  </a>
                </div>

                <div>
                  <h3 className="font-semibold text-base">Open-Meteo Elevation, Weather, GloFAS Flood &amp; Seasonal APIs</h3>
                  <p className="text-sm text-muted-foreground">
                    Point elevation (m) and 5-point ±0.001° (~222 m span) centred finite-difference slope/aspect from Copernicus DEM GLO-90 (~90 m), operational 1–16 day NWP forecasts (<code>precipitation_sum</code>, <code>temperature_2m_mean</code>, FAO ET0, modelled 0–1 cm soil moisture), Copernicus GloFAS v4 river discharge (~5 km, contextual), ECMWF SEAS5 51-member seasonal ensemble (Days +17..+30, contextual), and Historical Archive / Previous Runs APIs used for zero-leakage chronological evaluation. CC BY 4.0 (non-commercial) with Open-Meteo and Copernicus attribution.
                  </p>
                  <a
                    href="https://open-meteo.com/en/docs/elevation-api"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm text-primary hover:underline flex items-center gap-1 mt-1"
                  >
                    <LinkIcon className="h-3 w-3" />
                    open-meteo.com
                  </a>
                </div>

                <div>
                  <h3 className="font-semibold text-base">Sentinel Hub Statistical API (Sentinel-2 L2A)</h3>
                  <p className="text-sm text-muted-foreground">
                    Masked reflectance means for NDVI, NDWI (McFeeters) and NDMI over a 22 × 22 grid (~20 m spacing, 0.004° × 0.004° EPSG:4326 box), requiring Sentinel-2 SCL clear-sky classes [4, 5, 6] and ≥50% valid pixels within the past 30 days. Requires server OAuth credentials; withheld when unconfigured, cloudy or failed.
                  </p>
                  <a
                    href="https://docs.sentinel-hub.com/api/latest/api/statistical/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm text-primary hover:underline flex items-center gap-1 mt-1"
                  >
                    <LinkIcon className="h-3 w-3" />
                    docs.sentinel-hub.com
                  </a>
                </div>

                <div>
                  <h3 className="font-semibold text-base">Rwanda ADM2 Boundaries &amp; REMA 2018 District Context</h3>
                  <p className="text-sm text-muted-foreground">
                    30 Rwanda district polygons from Open Data Rwanda via geoBoundaries gbOpen RWA ADM2 (2012 representation, simplified, CC BY 4.0), joined with REMA (2018) <em>Assessment of Climate Change Vulnerability in Rwanda</em> Table 3.12 district-level exposure and vulnerability indices. Displayed strictly as dated historical district context separate from current physical hazard.
                  </p>
                  <a
                    href="https://www.geoboundaries.org/api/current/gbOpen/RWA/ADM2/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm text-primary hover:underline flex items-center gap-1 mt-1"
                  >
                    <LinkIcon className="h-3 w-3" />
                    geoboundaries.org (RWA ADM2)
                  </a>
                </div>

                <div>
                  <h3 className="font-semibold text-base">CHIRPS &amp; OpenTopography (Not Active in Current Assessment)</h3>
                  <p className="text-sm text-muted-foreground">
                    CHIRPS (0.05° gridded rainfall) is documented as a candidate higher-resolution precipitation input for later phases, not active in Phase 3. OpenTopography GeoTIFF raster decoding is disabled; point terrain uses Open-Meteo Copernicus DEM GLO-90.
                  </p>
                  <a
                    href="https://www.chc.ucsb.edu/data"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm text-primary hover:underline flex items-center gap-1 mt-1"
                  >
                    <LinkIcon className="h-3 w-3" />
                    chc.ucsb.edu/data
                  </a>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileText className="h-5 w-5" />
                Provisional Screening Methodology &amp; Limitations
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div>
                <h3 className="font-semibold text-base">Current Rainfall-Driven Flood Screen (ISI-hazard-screen-v1)</h3>
                <p className="text-sm text-muted-foreground">
                  Provisional, unvalidated 0–1 screen combining 7-day peak daily rainfall against a 50 mm/day benchmark (weight 0.5) and 7-day accumulated rainfall against a 100 mm benchmark (weight 0.5). Requires 7 consecutive valid daily NASA POWER observations within 10 days of the query date; returns unavailable (null) when data is missing or stale.
                </p>
              </div>

              <div>
                <h3 className="font-semibold text-base">Current Meteorological Drought Screen (ISI-hazard-screen-v1)</h3>
                <p className="text-sm text-muted-foreground">
                  Provisional, unvalidated 0–1 screen combining 30-day rainfall shortfall relative to day-weighted 1991–2020 monthly climatology (weight 0.8) and 30-day mean temperature anomaly scaled to +3 °C (weight 0.2). Requires 30 consecutive paired daily rainfall and temperature observations and a positive seasonal reference; returns unavailable (null) otherwise. Standardized SPI, SPEI and PDSI are withheld until a 30-year monthly distribution pipeline is integrated.
                </p>
              </div>

              <div>
                <h3 className="font-semibold text-base">Experimental Future Flood Prediction (7-Day Horizon · ISI-flood-predict-7d-v1)</h3>
                <p className="text-sm text-muted-foreground">
                  Short-term 7-day workflow combining Open-Meteo 7-day NWP rainfall forecast, antecedent 7-day NASA POWER rainfall, and 1991–2020 climatology via Ridge-calibrated linear regression (trained chronologically 2024-03–2025-06; held-out test 2025-07–2026-11 across 5 Rwanda provinces, n=2,490: RMSE 0.188 vs 0.225 climatology and 0.245 persistence; +30.0% MSE skill vs climatology; trigger ≥0.40 F1=0.285). River discharge (GloFAS v4), terrain, and Sentinel-2 indices are reported as separate context.
                </p>
              </div>

              <div>
                <h3 className="font-semibold text-base">Experimental Future Drought Prediction (30-Day Horizon · ISI-drought-predict-30d-v1)</h3>
                <p className="text-sm text-muted-foreground">
                  Medium-term 30-day workflow predicting strictly-future 30-day drought screening (Days +1..+30) alongside a 60-day cumulative trajectory ending Day +30 using antecedent 30-day NASA POWER drought state, 7-day NWP rainfall deficit, thermal anomaly stress, and 1991–2020 seasonal rainfall (held-out test 2025-07–2026-10, n=2,405: 30d RMSE 0.270 vs 0.293 climatology and 0.376 persistence, +14.6% MSE skill vs climatology, F1=0.425; cumulative 60d RMSE 0.190, +53.6% vs climatology, F1=0.703). Extended NWP Days +8..+15, ECMWF SEAS5 Days +17..+30, and Sentinel-2 indices are shown separately as uncalibrated context.
                </p>
              </div>

              <div>
                <h3 className="font-semibold text-base">Optical Indices &amp; Point Terrain</h3>
                <p className="text-sm text-muted-foreground">
                  Sentinel-2 L2A NDVI, NDWI and NDMI reflect the latest cloud-screened scene within 30 days (not continuous daily telemetry); land-cover classes and direct field soil-moisture probes are unavailable. Local slope is a 5-point ±0.001° (~222 m) derivative on a 90 m DEM, not a catchment or field terrain survey.
                </p>
              </div>

              <div>
                <h3 className="font-semibold text-base">GIS Visualization, Analytical Reporting &amp; Grounded AI Chat</h3>
                <p className="text-sm text-muted-foreground">
                  GIS layers, Insights views, printable/CSV/JSON analytical reports, and AI Chat responses explicitly separate five categories: (1) historical environmental observations, (2) current environmental conditions, (3) provisional current climate risk assessments (<code>ISI-hazard-screen-v1</code>), (4) experimental future predictions (7-day flood and 30-day drought), and (5) dated REMA (2018) Table 3.12 district vulnerability baselines. Coastal &lt;10 m elevation layers are excluded for highland Rwanda, and unconfigured Sentinel Hub WMTS tiles are disabled rather than shown as active overlays.
                </p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <BookOpen className="h-5 w-5" />
                Technical Stack
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                <div>
                  <h3 className="font-semibold text-base">Frontend</h3>
                  <p className="text-sm text-muted-foreground">
                    Next.js 15, React 19, TypeScript, Tailwind CSS, Radix UI, Framer Motion
                  </p>
                </div>

                <div>
                  <h3 className="font-semibold text-base">Data Visualization</h3>
                  <p className="text-sm text-muted-foreground">
                    Mapbox GL JS, React Map GL, Chart.js, Recharts, Turf.js
                  </p>
                </div>

                <div>
                  <h3 className="font-semibold text-base">State Management</h3>
                  <p className="text-sm text-muted-foreground">
                    TanStack Query, Zustand, React Hook Form, Zod
                  </p>
                </div>

                <div>
                  <h3 className="font-semibold text-base">API Integration</h3>
                  <p className="text-sm text-muted-foreground">
                    Next.js server routes, authenticated assessment and provider adapters
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Institutional context</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">
                REMA is the sole institutional case study for this academic platform. Its 2018 district vulnerability assessment (Table 3.12) provides dated historical context for adaptation planning and is displayed separately from current physical hazard screening. ISI screening models belong to the ISI research project and are not REMA operational systems. Consult Meteo Rwanda for official meteorological forecasts and competent national authorities for disaster warnings.
                {' '}
                <a className="text-primary underline" href="https://www.rema.gov.rw/about/overview" target="_blank" rel="noopener noreferrer">
                  REMA mandate
                </a>
              </p>
            </CardContent>
          </Card>

          <div className="text-center py-6 border-t">
            <p className="text-sm text-muted-foreground">
              Climate Risk Prediction and Visualization Platform · ISI App
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
