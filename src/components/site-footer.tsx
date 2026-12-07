import Link from 'next/link';
import { ShieldAlert, ExternalLink } from 'lucide-react';

export function SiteFooter() {
  return (
    <footer
      aria-label="ISI Platform Footer"
      className="border-t bg-background text-foreground"
    >
      <div className="container mx-auto px-4 py-12">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
          {/* Brand & Institutional Scope */}
          <div className="space-y-3 lg:col-span-1">
            <Link href="/" className="inline-flex items-center space-x-2">
              <div className="h-8 w-8 rounded-full bg-primary flex items-center justify-center shrink-0">
                <span className="text-primary-foreground font-bold text-sm">I</span>
              </div>
              <span className="font-bold text-lg whitespace-nowrap">ISI App</span>
            </Link>
            <p className="text-sm font-medium text-foreground">
              Climate Risk Prediction and Visualization Platform
            </p>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Academic environmental decision-support case study aligned with the{' '}
              <strong className="text-foreground">
                Rwanda Environment Management Authority (REMA)
              </strong>{' '}
              for environmental monitoring, vulnerability research, and adaptation planning across
              Rwanda&apos;s 30 districts.
            </p>
          </div>

          {/* Platform Navigation */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Platform Modules
            </h3>
            <ul className="space-y-2 text-sm">
              <li>
                <Link href="/map" className="text-muted-foreground hover:text-foreground transition-colors">
                  Interactive GIS Risk Map
                </Link>
              </li>
              <li>
                <Link href="/insights" className="text-muted-foreground hover:text-foreground transition-colors">
                  Climate Insights Dashboard
                </Link>
              </li>
              <li>
                <Link href="/notifications" className="text-muted-foreground hover:text-foreground transition-colors">
                  Environmental Risk Notifications
                </Link>
              </li>
              <li>
                <Link href="/ai-chat" className="text-muted-foreground hover:text-foreground transition-colors">
                  Grounded AI Climate Assistant
                </Link>
              </li>
              <li>
                <Link href="/community" className="text-muted-foreground hover:text-foreground transition-colors">
                  Community &amp; Awareness
                </Link>
              </li>
              <li>
                <Link href="/references" className="text-muted-foreground hover:text-foreground transition-colors">
                  Data Sources &amp; Methodology
                </Link>
              </li>
            </ul>
          </div>

          {/* Verified Environmental Data Attributions */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Data Attributions
            </h3>
            <ul className="space-y-2 text-xs text-muted-foreground">
              <li>
                <a
                  href="https://power.larc.nasa.gov/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
                >
                  NASA POWER (MERRA-2 / GEOS-IT)
                  <ExternalLink className="h-3 w-3 shrink-0" />
                </a>
              </li>
              <li>
                <a
                  href="https://open-meteo.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
                >
                  Open-Meteo &amp; Copernicus DEM / GloFAS / SEAS5 (CC BY 4.0)
                  <ExternalLink className="h-3 w-3 shrink-0" />
                </a>
              </li>
              <li>
                <a
                  href="https://www.geoboundaries.org/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
                >
                  geoBoundaries RWA ADM2 (Open Data Rwanda, CC BY 4.0)
                  <ExternalLink className="h-3 w-3 shrink-0" />
                </a>
              </li>
              <li>
                <span>REMA (2018) Climate Change Vulnerability Assessment, Table 3.12</span>
              </li>
              <li>
                <a
                  href="https://docs.sentinel-hub.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
                >
                  Sentinel Hub (Copernicus Sentinel-2 L2A)
                  <ExternalLink className="h-3 w-3 shrink-0" />
                </a>
              </li>
            </ul>
          </div>

          {/* Official Forecast & Institutional Disclaimer */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Institutional Notice
            </h3>
            <div className="rounded-lg border bg-muted/40 p-3.5 space-y-2 text-xs text-muted-foreground leading-relaxed">
              <div className="flex items-center gap-1.5 font-semibold text-foreground">
                <ShieldAlert className="h-4 w-4 text-amber-500 shrink-0" />
                <span>Research &amp; Decision-Support Scope</span>
              </div>
              <p>
                ISI hazard screening and experimental future risk models belong to the ISI academic
                research project, not REMA operational systems.
              </p>
              <p>
                ISI App is <strong className="text-foreground">not</strong> an official weather
                forecasting or national warning service. Consult{' '}
                <strong className="text-foreground">Meteo Rwanda</strong> and competent national
                authorities for official forecasts and emergency instructions.
              </p>
            </div>
          </div>
        </div>

        {/* Bottom Copyright / Provenance Bar */}
        <div className="mt-10 pt-6 border-t flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-muted-foreground">
          <p>
            &copy; 2026 ISI App &middot; Climate Risk Prediction and Visualization Platform (REMA Case Study).
          </p>
          <p className="text-center sm:text-right">
            Current hazard screening, experimental predictions, and REMA 2018 vulnerability are reported separately.
          </p>
        </div>
      </div>
    </footer>
  );
}
