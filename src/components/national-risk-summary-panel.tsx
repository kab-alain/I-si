'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Globe, RefreshCw, Loader2, Droplets, Sun, AlertTriangle } from 'lucide-react';
import { RWANDA_PROVINCES, type RwandaProvince } from '@/lib/data/rwanda-districts';
import type { NationalRiskSnapshot } from '@/lib/server/national-risk-scan';
import toast from 'react-hot-toast';

export function NationalRiskSummaryPanel({
  refreshSignal = 0,
  onScanComplete,
}: {
  refreshSignal?: number;
  onScanComplete?: () => void;
}) {
  const [snapshot, setSnapshot] = useState<NationalRiskSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [provinceFilter, setProvinceFilter] = useState<RwandaProvince | 'All'>('All');
  const [sortBy, setSortBy] = useState<'flood' | 'drought' | 'name'>('flood');

  const fetchSnapshot = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/assessments/national', { cache: 'no-store' });
      const data = await res.json();
      if (res.ok) setSnapshot(data.snapshot ?? null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSnapshot();
  }, [fetchSnapshot, refreshSignal]);

  const handleRunScan = async () => {
    setScanning(true);
    try {
      toast('Scanning all 30 Rwanda districts (NASA POWER + Open-Meteo NWP)…');
      const res = await fetch('/api/assessments/national', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'National scan failed');
      setSnapshot(data.snapshot);
      toast.success(data.message);
      if (onScanComplete) onScanComplete();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Scan failed');
    } finally {
      setScanning(false);
    }
  };

  const rows = useMemo(() => {
    if (!snapshot) return [];
    const list =
      provinceFilter === 'All'
        ? [...snapshot.districts]
        : snapshot.districts.filter((d) => d.province === provinceFilter);
    return list.sort((a, b) => {
      if (sortBy === 'name') return a.district.localeCompare(b.district);
      if (sortBy === 'flood') return (b.currentFlood ?? -1) - (a.currentFlood ?? -1);
      return (b.currentDrought ?? -1) - (a.currentDrought ?? -1);
    });
  }, [snapshot, provinceFilter, sortBy]);

  const scoreBadge = (v: number | null) => {
    if (v === null) return <Badge variant="outline" className="text-[11px]">N/A</Badge>;
    const pct = Math.round(v * 100);
    if (pct >= 65) return <Badge variant="destructive" className="text-[11px]">{pct}% High</Badge>;
    if (pct >= 40) return <Badge className="bg-amber-500 text-black text-[11px]">{pct}% Mod</Badge>;
    return (
      <Badge variant="outline" className="text-emerald-500 border-emerald-500/40 bg-emerald-500/10 text-[11px]">
        {pct}% Low
      </Badge>
    );
  };

  return (
    <Card className="shadow-sm">
      <CardHeader className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Globe className="h-5 w-5 text-sky-500" />
              National 30-District Risk Snapshot &amp; Auto-Scanner
            </CardTitle>
            <CardDescription className="text-xs mt-1">
              Scans all 30 Rwanda ADM2 districts, updates the live national map choropleths, and
              automatically queues candidate alerts for Analyst review when thresholds are exceeded.
            </CardDescription>
          </div>
          <Button size="sm" onClick={handleRunScan} disabled={scanning} className="shrink-0">
            {scanning ? (
              <>
                <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                Scanning 30 Districts…
              </>
            ) : (
              <>
                <RefreshCw className="h-4 w-4 mr-1.5" />
                Run 30-District Scan
              </>
            )}
          </Button>
        </div>

        {snapshot && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Badge variant="secondary">
              {snapshot.validCount}/{snapshot.districtCount} valid
            </Badge>
            <Badge variant={snapshot.highFloodCount > 0 ? 'destructive' : 'outline'}>
              <Droplets className="h-3 w-3 mr-1" />
              {snapshot.highFloodCount} high flood
            </Badge>
            <Badge variant={snapshot.highDroughtCount > 0 ? 'destructive' : 'outline'}>
              <Sun className="h-3 w-3 mr-1" />
              {snapshot.highDroughtCount} high drought
            </Badge>
            <Badge variant="outline">
              <AlertTriangle className="h-3 w-3 mr-1 text-amber-500" />
              {snapshot.queuedAlertsCount} alerts queued
            </Badge>
            <span className="text-[11px] text-muted-foreground ml-auto">
              Last scanned {new Date(snapshot.generatedAt).toLocaleString()} by {snapshot.scannedBy}
            </span>
          </div>
        )}

        {snapshot && (
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter national snapshot by province"
              value={provinceFilter}
              onChange={(e) => setProvinceFilter(e.target.value as RwandaProvince | 'All')}
              className="h-8 rounded-md border border-input bg-background px-2.5 text-xs"
            >
              <option value="All">All Provinces (30)</option>
              {RWANDA_PROVINCES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
            <select
              aria-label="Sort districts"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="h-8 rounded-md border border-input bg-background px-2.5 text-xs"
            >
              <option value="flood">Sort by Flood Risk (Highest)</option>
              <option value="drought">Sort by Drought Risk (Highest)</option>
              <option value="name">Sort Alphabetically</option>
            </select>
          </div>
        )}
      </CardHeader>

      <CardContent className="p-0">
        {loading ? (
          <div className="p-6 space-y-2">
            <div className="h-8 bg-muted rounded animate-pulse" />
            <div className="h-8 bg-muted rounded animate-pulse" />
          </div>
        ) : !snapshot ? (
          <div className="p-8 text-center space-y-3 border-t">
            <p className="text-sm text-muted-foreground">
              No national 30-district risk snapshot has been run yet. Click <strong>Run 30-District Scan</strong> above to compute live risk across all 30 Rwanda districts.
            </p>
          </div>
        ) : (
          <div className="max-h-[420px] overflow-auto border-t">
            <table className="w-full text-xs text-left">
              <thead className="sticky top-0 bg-card z-10 border-b text-muted-foreground uppercase text-[11px]">
                <tr>
                  <th className="px-3 py-2.5 font-semibold">District</th>
                  <th className="px-3 py-2.5 font-semibold">Province</th>
                  <th className="px-3 py-2.5 font-semibold">Current Flood</th>
                  <th className="px-3 py-2.5 font-semibold">7d Flood Pred</th>
                  <th className="px-3 py-2.5 font-semibold">Current Drought</th>
                  <th className="px-3 py-2.5 font-semibold">30d Drought Pred</th>
                  <th className="px-3 py-2.5 font-semibold">7d / 30d Rain</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((d) => (
                  <tr key={d.district} className="hover:bg-muted/30">
                    <td className="px-3 py-2 font-medium whitespace-nowrap">{d.district}</td>
                    <td className="px-3 py-2 text-muted-foreground whitespace-nowrap">
                      {d.province.replace(' Province', '')}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">{scoreBadge(d.currentFlood)}</td>
                    <td className="px-3 py-2 whitespace-nowrap">{scoreBadge(d.predictedFlood7d)}</td>
                    <td className="px-3 py-2 whitespace-nowrap">{scoreBadge(d.currentDrought)}</td>
                    <td className="px-3 py-2 whitespace-nowrap">{scoreBadge(d.predictedDrought30d)}</td>
                    <td className="px-3 py-2 font-mono whitespace-nowrap text-muted-foreground">
                      {d.rain7dMm !== null ? `${d.rain7dMm.toFixed(0)}mm` : 'N/A'} /{' '}
                      {d.rain30dMm !== null ? `${d.rain30dMm.toFixed(0)}mm` : 'N/A'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
