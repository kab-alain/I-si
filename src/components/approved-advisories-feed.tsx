'use client';

import { useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { AlertTriangle, Droplets, RefreshCw, ShieldCheck } from 'lucide-react';
import type { RiskAlert } from '@/lib/types/alerts';

export function ApprovedAdvisoriesFeed() {
  const [advisories, setAdvisories] = useState<RiskAlert[]>([]);
  const [loading, setLoading] = useState(true);

  const loadAdvisories = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/alerts?scope=public');
      if (!res.ok) return;
      const data = await res.json();
      setAdvisories(data.alerts ?? []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAdvisories();
  }, []);

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg">
              <ShieldCheck className="h-5 w-5 text-emerald-600" />
              Analyst-Approved Indicative Environmental Advisories
            </CardTitle>
            <CardDescription className="text-xs mt-1">
              Only notifications reviewed and approved by an authorized ISI Analyst appear here.
              For official weather forecasts or emergency warnings, consult Meteo Rwanda and national authorities.
            </CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={loadAdvisories} disabled={loading}>
            <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="space-y-2">
            {[1, 2].map((i) => (
              <div key={i} className="h-16 rounded bg-muted animate-pulse" />
            ))}
          </div>
        ) : advisories.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-6">
            No analyst-approved environmental risk advisories are currently active.
          </p>
        ) : (
          <div className="space-y-3">
            {advisories.map((item) => (
              <div key={item.id} className="rounded-lg border p-3.5 space-y-1.5 bg-card">
                <div className="flex items-center gap-2 flex-wrap">
                  {item.type === 'flood' ? (
                    <Droplets className="h-4 w-4 text-blue-600" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 text-amber-600" />
                  )}
                  <span className="font-semibold text-sm capitalize">
                    {item.type} Indicator — {item.score}/100
                  </span>
                  <Badge variant="secondary" className="text-[11px]">
                    {item.analysisType === 'prediction'
                      ? `Experimental Future Prediction (${item.horizonDays ?? (item.type === 'flood' ? 7 : 30)}d)`
                      : 'Current Assessment'}
                  </Badge>
                  <Badge className="bg-emerald-600 text-white text-[11px]">Analyst-Approved</Badge>
                </div>
                <p className="text-xs text-muted-foreground">{item.message}</p>
                <p className="text-[11px] text-muted-foreground font-mono">
                  {item.district ? `${item.district} District · ` : ''}
                  {item.targetWindow
                    ? `Target window ${item.targetWindow.from}..${item.targetWindow.to}`
                    : item.dataFreshnessAsOf
                      ? `Observations through ${item.dataFreshnessAsOf}`
                      : `Issued ${new Date(item.createdAt).toLocaleDateString()}`}
                  {item.reviewedByEmail ? ` · Reviewed by ${item.reviewedByEmail}` : ''}
                </p>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
