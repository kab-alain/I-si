'use client';

import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { RefreshCw, ArrowRight } from 'lucide-react';
import { useLocationAnalytics } from '@/hooks/use-location-analytics';

// Kigali (Nyarugenge District) reference point inside Rwanda ADM2 boundaries.
const KIGALI_COORDS = { lat: -1.9536, lon: 30.0606 };

const fmt = (n: number | null | undefined, unit = '', digits = 1) =>
  n == null || !Number.isFinite(n) ? 'Unavailable' : `${n.toFixed(digits)}${unit}`;

const level = (n: number | null) =>
  n === null ? 'Unavailable' : n >= 0.75 ? 'High' : n >= 0.4 ? 'Moderate' : 'Low';

export function AIRiskPredictor() {
  const { data: a, isLoading, isFetching, error, refetch } = useLocationAnalytics(
    KIGALI_COORDS.lat,
    KIGALI_COORDS.lon
  );

  return (
    <Card className="overflow-hidden">
      <CardHeader className="pb-2">
        <CardTitle className="text-base">Current environmental hazard screening</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        <p className="text-xs text-muted-foreground">
          Provisional research screening from NASA POWER daily observations (0.5° × 0.625° grid)
          and 1991–2020 climatology. Incomplete or stale data is shown as unavailable rather than
          low risk.
        </p>

        {isLoading ? (
          <div className="flex items-center gap-2 py-4 text-muted-foreground">
            <RefreshCw className="h-4 w-4 animate-spin" />
            <span>Loading Kigali ({KIGALI_COORDS.lat.toFixed(4)}°, {KIGALI_COORDS.lon.toFixed(4)}°) screening…</span>
          </div>
        ) : !a ? (
          <div className="space-y-3 rounded-lg border bg-muted/40 p-3">
            <p className="text-sm font-medium">
              {error?.message || 'Current environmental assessment unavailable.'}
            </p>
            <p className="text-xs text-muted-foreground">
              Open the interactive map after signing in to inspect location-specific meteorological,
              terrain, optical and historical REMA 2018 district indicators across Rwanda.
            </p>
            <Button asChild size="sm" variant="outline">
              <Link href="/map">
                Open interactive map
                <ArrowRight className="ml-2 h-3.5 w-3.5" />
              </Link>
            </Button>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-xs text-muted-foreground">Reference location</p>
                <p className="font-semibold">
                  {a.district.name} District ({a.lat.toFixed(4)}°, {a.lon.toFixed(4)}°)
                </p>
                <p className="text-xs text-muted-foreground">
                  {a.from && a.asOf ? `Window: ${a.from} to ${a.asOf}` : 'Observation window unavailable'}
                </p>
              </div>
              <span className="text-[11px] font-mono text-muted-foreground">{a.method}</span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-lg border p-2.5">
                <p className="text-xs text-muted-foreground">Flood screen (7d rain)</p>
                <p className="font-semibold">
                  {a.flood === null ? 'Unavailable' : `${Math.round(a.flood * 100)} / 100 · ${level(a.flood)}`}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  7d: {fmt(a.rain7, ' mm')} · Peak: {fmt(a.peak, ' mm/day')}
                </p>
              </div>
              <div className="rounded-lg border p-2.5">
                <p className="text-xs text-muted-foreground">Drought screen (30d)</p>
                <p className="font-semibold">
                  {a.drought === null ? 'Unavailable' : `${Math.round(a.drought * 100)} / 100 · ${level(a.drought)}`}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  30d: {fmt(a.rain30, ' mm')} · ΔT: {fmt(a.anomaly, ' °C')}
                </p>
              </div>
            </div>

            <p className="text-xs text-muted-foreground">
              Historical district baseline (REMA, 2018 Table 3.12): exposure{' '}
              {a.district.exposure.toFixed(3)}, vulnerability {a.district.vulnerability.toFixed(3)}.
              Separate from current physical hazard.
            </p>

            <Button
              onClick={() => refetch()}
              disabled={isFetching}
              variant="outline"
              className="w-full"
            >
              <RefreshCw className={`h-4 w-4 mr-2 ${isFetching ? 'animate-spin' : ''}`} />
              Refresh Screening
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  );
}
