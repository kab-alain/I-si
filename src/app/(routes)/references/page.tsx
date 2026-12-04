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
              Sources and methods for the REMA environmental decision-support case study.
            </p>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Database className="h-5 w-5" />
                Data Sources
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-3">
                <div>
                  <h3 className="font-semibold text-base">NASA POWER</h3>
                  <p className="text-sm text-muted-foreground">
                    Prediction of Worldwide Energy Resources - Meteorological and solar data
                  </p>
                  <a
                    href="https://power.larc.nasa.gov"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm text-primary hover:underline flex items-center gap-1 mt-1"
                  >
                    <LinkIcon className="h-3 w-3" />
                    power.larc.nasa.gov
                  </a>
                </div>

                <div>
                  <h3 className="font-semibold text-base">CHIRPS</h3>
                  <p className="text-sm text-muted-foreground">
                    Climate Hazards Group InfraRed Precipitation with Station data
                  </p>
                  <a
                    href="https://www.chc.ucsb.edu/data/chirps"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm text-primary hover:underline flex items-center gap-1 mt-1"
                  >
                    <LinkIcon className="h-3 w-3" />
                    chc.ucsb.edu/data/chirps
                  </a>
                </div>

                <div>
                  <h3 className="font-semibold text-base">Sentinel Hub</h3>
                  <p className="text-sm text-muted-foreground">
                    Sentinel-2 satellite imagery and vegetation indices
                  </p>
                  <a
                    href="https://www.sentinel-hub.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm text-primary hover:underline flex items-center gap-1 mt-1"
                  >
                    <LinkIcon className="h-3 w-3" />
                    sentinel-hub.com
                  </a>
                </div>

                <div>
                  <h3 className="font-semibold text-base">Open-Meteo</h3>
                  <p className="text-sm text-muted-foreground">
                    External archive, forecast and elevation products
                  </p>
                  <a
                    href="https://open-meteo.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm text-primary hover:underline flex items-center gap-1 mt-1"
                  >
                    <LinkIcon className="h-3 w-3" />
                    open-meteo.com
                  </a>
                </div>

                <div>
                  <h3 className="font-semibold text-base">NISR AGOL Geospatial Data</h3>
                  <p className="text-sm text-muted-foreground">
                    National Institute of Statistics of Rwanda - Geospatial reference for the sector-office point directory
                  </p>
                  <a
                    href="https://geospatial-open-data-site-nisrgis.hub.arcgis.com/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm text-primary hover:underline flex items-center gap-1 mt-1"
                  >
                    <LinkIcon className="h-3 w-3" />
                    statistics.gov.rw
                  </a>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileText className="h-5 w-5" />
                Methodology
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div>
                <h3 className="font-semibold text-base">Risk Assessment</h3>
                <p className="text-sm text-muted-foreground">
                  Current scores summarize physical hazard indicators. Exposure and dated vulnerability information are needed to assess community risk.
                </p>
              </div>

              <div>
                <h3 className="font-semibold text-base">Drought Detection</h3>
                <p className="text-sm text-muted-foreground">
                  The dashboard compares recent rainfall with an earlier period and a temperature reference. Missing inputs can currently produce fallback scores.
                </p>
              </div>

              <div>
                <h3 className="font-semibold text-base">Flood Risk</h3>
                <p className="text-sm text-muted-foreground">
                  The dashboard combines recent rainfall, elevation and slope. Future flood and drought estimates use experimental methods whose predictive skill has yet to be established.
                </p>
              </div>

              <div>
                <h3 className="font-semibold text-base">Vegetation Health</h3>
                <p className="text-sm text-muted-foreground">
                  Numeric vegetation and moisture series include prototype-generated values. Configured imagery layers are separate provider products.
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
                    Next.js server routes, provider adapters and browser queries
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
                REMA is the sole case study for this academic platform. Its 2018 district vulnerability assessment provides dated context for adaptation planning. ISI estimates are experimental. Consult Meteo Rwanda for official meteorological forecasts and competent authorities for disaster warnings.
                {' '}<a className="text-primary underline" href="https://www.rema.gov.rw/about/overview">REMA mandate</a>
                {' · '}<a className="text-primary underline" href="https://rema.gov.rw/fileadmin/templates/Documents/rema_doc/Reports_Updated/2018%20Assessment%20of%20climate%20change%20vulnerability%20in%20Rwanda.pdf">2018 vulnerability assessment</a>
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
