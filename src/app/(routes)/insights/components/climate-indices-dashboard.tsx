'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { AlertCircle } from 'lucide-react';

export function ClimateIndicesDashboard() {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle className="text-base">Standardized Climate Indices (SPI / SPEI / PDSI)</CardTitle>
        <Badge variant="outline">Unavailable</Badge>
      </CardHeader>
      <CardContent className="space-y-2 text-sm text-muted-foreground">
        <div className="flex items-start gap-2">
          <AlertCircle className="h-4 w-4 text-amber-500 mt-0.5 shrink-0" />
          <p>
            Standardized Precipitation Index (SPI), Standardized Precipitation Evapotranspiration
            Index (SPEI) and Palmer Drought Severity Index (PDSI) are currently withheld rather than
            approximated from short daily z-scores.
          </p>
        </div>
        <p className="text-xs">
          Scientifically valid SPI/SPEI values require a 30+ year monthly climatological series
          fitted to an appropriate probability distribution (e.g., Gamma or Log-Logistic). Use the
          Current Environmental Hazard Screening card above for 30-day NASA POWER precipitation
          deficits and temperature anomalies relative to the 1991–2020 monthly climatology.
        </p>
      </CardContent>
    </Card>
  );
}
