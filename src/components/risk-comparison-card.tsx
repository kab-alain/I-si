'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ArrowDownRight, ArrowRight, ArrowUpRight, HelpCircle, Scale } from 'lucide-react';
import { useLocationAnalytics } from '@/hooks/use-location-analytics';
import { useLocationPredictions } from '@/hooks/use-location-predictions';
import {
  buildCurrentVsFutureComparison,
  type HazardChangeComparison,
  type RiskChangeDirection,
} from '@/lib/data/risk-comparison';

function fmtScore(score: number | null): string {
  if (score === null || !Number.isFinite(score)) return 'Unavailable';
  return `${Math.round(score * 100)} / 100`;
}

function directionBadge(direction: RiskChangeDirection, deltaPoints: number | null) {
  const deltaStr =
    deltaPoints === null ? '' : ` (${deltaPoints >= 0 ? '+' : ''}${deltaPoints.toFixed(1)} pts)`;

  switch (direction) {
    case 'increasing':
      return (
        <Badge className="bg-orange-600 text-white border-orange-700 gap-1 text-[11px]">
          <ArrowUpRight className="h-3 w-3" />
          Increasing{deltaStr}
        </Badge>
      );
    case 'decreasing':
      return (
        <Badge className="bg-emerald-600 text-white border-emerald-700 gap-1 text-[11px]">
          <ArrowDownRight className="h-3 w-3" />
          Decreasing{deltaStr}
        </Badge>
      );
    case 'stable':
      return (
        <Badge variant="secondary" className="gap-1 text-[11px]">
          <ArrowRight className="h-3 w-3" />
          Stable{deltaStr}
        </Badge>
      );
    default:
      return (
        <Badge variant="outline" className="gap-1 text-[11px] text-muted-foreground">
          <HelpCircle className="h-3 w-3" />
          Unavailable
        </Badge>
      );
  }
}

function HazardRow({ item }: { item: HazardChangeComparison }) {
  const title = item.hazard === 'flood' ? 'Flood Hazard (7-Day Horizon)' : 'Drought Hazard (30-Day Horizon)';

  return (
    <div className="rounded-xl border p-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h4 className="font-semibold text-sm">{title}</h4>
        {directionBadge(item.direction, item.deltaPoints)}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
        <div className="rounded-lg border bg-muted/30 p-2.5 space-y-1">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] uppercase font-semibold text-muted-foreground">
              Current Assessment
            </span>
            <span className="text-[10px] font-mono text-muted-foreground">{item.currentMethod}</span>
          </div>
          <p className="text-base font-bold text-foreground">{fmtScore(item.currentScore)}</p>
          <p className="text-[11px] text-muted-foreground capitalize">
            Level: {item.currentClassification} · Observed: {item.currentWindow}
          </p>
        </div>

        <div className="rounded-lg border bg-primary/5 border-primary/20 p-2.5 space-y-1">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] uppercase font-semibold text-primary">
              Future Prediction ({item.futureHorizonDays}d)
            </span>
            <span className="text-[10px] font-mono text-muted-foreground">{item.futureMethod}</span>
          </div>
          <p className="text-base font-bold text-foreground">{fmtScore(item.futureScore)}</p>
          <p className="text-[11px] text-muted-foreground capitalize">
            Level: {item.futureClassification} · Target: {item.futureTargetWindow}
          </p>
          {item.companionScore !== undefined && item.companionWindow && (
            <p className="text-[10px] text-muted-foreground pt-1 border-t">
              60d cumulative trajectory: <strong className="text-foreground">{fmtScore(item.companionScore)}</strong>{' '}
              ({item.companionWindow})
            </p>
          )}
        </div>
      </div>

      <p className="text-xs text-muted-foreground">{item.interpretation}</p>
    </div>
  );
}

export function RiskComparisonCard({
  lat,
  lon,
  compact = false,
}: {
  lat?: number | null;
  lon?: number | null;
  compact?: boolean;
}) {
  const { data: assessment, isLoading: assessmentLoading } = useLocationAnalytics(lat, lon);
  const { data: prediction, isLoading: predictionLoading } = useLocationPredictions(lat, lon);

  const isLoading = assessmentLoading || predictionLoading;

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <Scale className="h-4 w-4 text-primary" />
            <CardTitle className="text-base">Current vs Future Risk Change</CardTitle>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            <Badge variant="outline" className="text-[10px]">Assessment</Badge>
            <span className="text-[10px] text-muted-foreground">vs</span>
            <Badge variant="secondary" className="text-[10px]">Experimental Prediction</Badge>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {!assessment ? (
          <p className="text-xs text-muted-foreground" role="status">
            {lat == null || lon == null
              ? 'Select a district or point inside Rwanda to compare current risk conditions against experimental future predictions.'
              : isLoading
                ? 'Loading current assessment and future prediction workflows…'
                : 'Current assessment unavailable; side-by-side comparison cannot be computed.'}
          </p>
        ) : (
          (() => {
            const cmp = buildCurrentVsFutureComparison(assessment, prediction);
            return (
              <>
                <p className="text-xs text-muted-foreground">
                  <strong className="text-foreground">{cmp.districtName} District</strong> · Analysis{' '}
                  {cmp.analysisDate.slice(0, 10)}
                  {cmp.predictionGeneratedAt
                    ? ` · Forecast run ${cmp.predictionGeneratedAt.slice(0, 16).replace('T', ' ')} UTC`
                    : ' · Future predictions unavailable'}
                </p>

                <div className={compact ? 'space-y-3' : 'grid lg:grid-cols-2 gap-3'}>
                  <HazardRow item={cmp.flood} />
                  <HazardRow item={cmp.drought} />
                </div>

                <div className="rounded-lg border bg-muted/30 p-2.5 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="font-semibold text-foreground">
                      Separate Historical Vulnerability Context (REMA 2018)
                    </span>
                    <Badge variant="outline" className="text-[10px]">
                      Baseline 2018
                    </Badge>
                  </div>
                  <p className="text-muted-foreground">
                    {cmp.vulnerabilityContext.district} District · Exposure{' '}
                    <strong className="text-foreground">
                      {cmp.vulnerabilityContext.exposure.toFixed(3)}
                    </strong>{' '}
                    · Vulnerability{' '}
                    <strong className="text-foreground">
                      {cmp.vulnerabilityContext.vulnerability.toFixed(3)}
                    </strong>{' '}
                    (0–1 scale, Table 3.12). Not combined with physical scores.
                  </p>
                </div>

                <p className="text-[11px] text-muted-foreground leading-relaxed">{cmp.caveat}</p>
              </>
            );
          })()
        )}
      </CardContent>
    </Card>
  );
}
