'use client';

import { useCallback, useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Database, Trash2, HardDrive, RefreshCw, Activity } from 'lucide-react';
import { cleanupCache, clearStore, getCacheStats } from '@/lib/db/cache-service';
import toast from 'react-hot-toast';
import type { MaintenanceTelemetry } from './types';

interface AdminDataSectionProps {
  telemetry: MaintenanceTelemetry | null;
  onRefresh: () => void;
}

export function AdminDataSection({ telemetry, onRefresh }: AdminDataSectionProps) {
  const [pruneDays, setPruneDays] = useState(30);
  const [pruning, setPruning] = useState(false);

  const [cacheStats, setCacheStats] = useState<
    Record<string, { count: number; oldestEntry: number; newestEntry: number }>
  >({});
  const [cacheBusy, setCacheBusy] = useState(false);

  const loadCacheStats = useCallback(async () => {
    try {
      const res = await getCacheStats();
      setCacheStats(res.stores ?? {});
    } catch {
      setCacheStats({});
    }
  }, []);

  useEffect(() => {
    loadCacheStats();
  }, [loadCacheStats]);

  const handlePruneAnalyses = async () => {
    setPruning(true);
    try {
      const res = await fetch('/api/admin/maintenance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'prune_analyses', olderThanDays: pruneDays }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to prune analyses');
      toast.success(data.message);
      onRefresh();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Prune failed');
    } finally {
      setPruning(false);
    }
  };

  const handleClearExpiredCache = async () => {
    setCacheBusy(true);
    try {
      await cleanupCache();
      await loadCacheStats();
      toast.success('Cleared expired IndexedDB cache entries');
    } finally {
      setCacheBusy(false);
    }
  };

  const handlePurgeAllCache = async () => {
    setCacheBusy(true);
    try {
      const storeNames = Object.keys(cacheStats);
      for (const s of storeNames) {
        await clearStore(s);
      }
      await loadCacheStats();
      toast.success('Purged all local browser climate caches');
    } finally {
      setCacheBusy(false);
    }
  };

  const tableEntries = Object.entries(telemetry?.tableCounts ?? {});
  const totalCachedItems = Object.values(cacheStats).reduce((acc, s) => acc + s.count, 0);

  return (
    <div className="space-y-6">
      {/* PostgreSQL Table Footprint */}
      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Database className="h-5 w-5 text-emerald-500" />
            PostgreSQL Table Row Counts
          </CardTitle>
          <CardDescription className="text-xs">
            Live record footprint across all 9 relational tables
            {telemetry?.services.database.latencyMs !== undefined
              ? ` · query latency ${telemetry.services.database.latencyMs} ms`
              : ''}
            .
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {tableEntries.map(([name, count]) => (
              <div key={name} className="rounded-lg border bg-muted/30 p-3">
                <p className="text-[11px] font-mono text-muted-foreground truncate" title={name}>
                  {name}
                </p>
                <p className="text-xl font-bold mt-1">{count}</p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Environmental Analyses Monitor & Retention Prune */}
      <Card className="shadow-sm">
        <CardHeader className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Activity className="h-5 w-5 text-sky-500" />
                Environmental Analyses &amp; Predictions
              </CardTitle>
              <CardDescription className="text-xs mt-1">
                Recent runs persisted in <code>environmental_analyses</code>. Prune older records to keep storage lean.
              </CardDescription>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <select
                aria-label="Prune analyses older than days"
                value={pruneDays}
                onChange={(e) => setPruneDays(Number(e.target.value))}
                className="h-8 rounded-md border border-input bg-background px-2.5 text-xs"
              >
                <option value={7}>Older than 7 days</option>
                <option value={30}>Older than 30 days</option>
                <option value={90}>Older than 90 days</option>
                <option value={180}>Older than 180 days</option>
              </select>
              <Button
                size="sm"
                variant="outline"
                className="h-8 text-xs text-destructive hover:text-destructive"
                disabled={pruning}
                onClick={handlePruneAnalyses}
              >
                <Trash2 className="h-3.5 w-3.5 mr-1.5" />
                {pruning ? 'Pruning…' : 'Prune Analyses'}
              </Button>
            </div>
          </div>

          {telemetry && telemetry.analysisSummary.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {telemetry.analysisSummary.map((item) => (
                <Badge
                  key={`${item.analysisType}-${item.status}`}
                  variant={item.status === 'stale' || item.status === 'unavailable' ? 'destructive' : 'secondary'}
                  className="text-xs font-normal"
                >
                  {item.analysisType} · {item.status}: <strong className="ml-1">{item.count}</strong>
                </Badge>
              ))}
            </div>
          )}
        </CardHeader>

        <CardContent className="p-0">
          {!telemetry || telemetry.recentAnalyses.length === 0 ? (
            <div className="p-8 text-center text-sm text-muted-foreground border-t">
              No environmental analyses recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left border-t">
                <thead className="bg-muted/30 text-muted-foreground uppercase text-xs">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Generated</th>
                    <th className="px-4 py-2.5 font-semibold">Type</th>
                    <th className="px-4 py-2.5 font-semibold">Hazard</th>
                    <th className="px-4 py-2.5 font-semibold">District</th>
                    <th className="px-4 py-2.5 font-semibold">Status</th>
                    <th className="px-4 py-2.5 font-semibold">Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {telemetry.recentAnalyses.map((row) => (
                    <tr key={row.id} className="hover:bg-muted/30">
                      <td className="px-4 py-2.5 text-xs text-muted-foreground whitespace-nowrap">
                        {new Date(row.generatedAt).toLocaleString()}
                      </td>
                      <td className="px-4 py-2.5 text-xs capitalize whitespace-nowrap">
                        {row.analysisType}
                        {row.horizonDays ? ` (${row.horizonDays}d)` : ''}
                      </td>
                      <td className="px-4 py-2.5 text-xs capitalize whitespace-nowrap">
                        {row.hazardType}
                      </td>
                      <td className="px-4 py-2.5 text-xs whitespace-nowrap">
                        {row.district || `${row.lat.toFixed(2)}, ${row.lon.toFixed(2)}`}
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <Badge
                          variant={
                            row.status === 'stale' || row.status === 'unavailable'
                              ? 'destructive'
                              : 'outline'
                          }
                          className="text-[11px] capitalize"
                        >
                          {row.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-2.5 text-xs font-mono whitespace-nowrap">
                        {row.score !== null ? row.score.toFixed(2) : 'N/A'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Local Browser IndexedDB Cache Controls */}
      <Card className="shadow-sm">
        <CardHeader>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <HardDrive className="h-5 w-5 text-violet-500" />
                Browser Offline Cache (IndexedDB)
              </CardTitle>
              <CardDescription className="text-xs mt-1">
                Inspect and clear client-side <code>ClimateRiskCache</code> stores ({totalCachedItems} cached entries in this browser).
              </CardDescription>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <Button
                size="sm"
                variant="outline"
                className="h-8 text-xs"
                disabled={cacheBusy}
                onClick={handleClearExpiredCache}
              >
                <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
                Clear Expired
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="h-8 text-xs text-destructive hover:text-destructive"
                disabled={cacheBusy || totalCachedItems === 0}
                onClick={handlePurgeAllCache}
              >
                <Trash2 className="h-3.5 w-3.5 mr-1.5" />
                Purge Local Cache
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {Object.entries(cacheStats).map(([storeName, info]) => (
              <div key={storeName} className="rounded-lg border bg-muted/30 p-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-medium">{storeName}</span>
                  <Badge variant="secondary">{info.count}</Badge>
                </div>
                <p className="text-[11px] text-muted-foreground mt-1">
                  {info.newestEntry
                    ? `Newest: ${new Date(info.newestEntry).toLocaleString()}`
                    : 'Empty store'}
                </p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
