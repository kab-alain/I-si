'use client';

import { useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Settings, Save, Database, RotateCcw } from 'lucide-react';
import type { SystemConfig } from '@/lib/db/settings-db';
import toast from 'react-hot-toast';

export function AdminConfigPanel({ refreshSignal = 0 }: { refreshSignal?: number }) {
  const [config, setConfig] = useState<SystemConfig | null>(null);
  const [savedConfig, setSavedConfig] = useState<SystemConfig | null>(null);
  const [defaultConfig, setDefaultConfig] = useState<SystemConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch('/api/admin/config', { cache: 'no-store' });
        const data = await res.json();
        if (active && res.ok && data.config) {
          setConfig(data.config);
          setSavedConfig(data.config);
          if (data.defaults) setDefaultConfig(data.defaults);
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [refreshSignal]);

  const hasUnsavedChanges =
    Boolean(config && savedConfig) &&
    JSON.stringify({
      thresholds: config?.thresholds,
      maxDataLagDays: config?.maxDataLagDays,
      notificationRadiusKm: config?.notificationRadiusKm,
      authorizedDataSources: config?.authorizedDataSources,
    }) !==
      JSON.stringify({
        thresholds: savedConfig?.thresholds,
        maxDataLagDays: savedConfig?.maxDataLagDays,
        notificationRadiusKm: savedConfig?.notificationRadiusKm,
        authorizedDataSources: savedConfig?.authorizedDataSources,
      });

  const handleSave = async () => {
    if (!config) return;
    setSaving(true);
    try {
      const res = await fetch('/api/admin/config', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          thresholds: config.thresholds,
          maxDataLagDays: config.maxDataLagDays,
          notificationRadiusKm: config.notificationRadiusKm,
          authorizedDataSources: config.authorizedDataSources,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save configuration');
      setConfig(data.config);
      setSavedConfig(data.config);
      toast.success('System configuration saved');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefaults = () => {
    if (!config || !defaultConfig) return;
    setConfig({
      ...config,
      thresholds: { ...defaultConfig.thresholds },
      maxDataLagDays: defaultConfig.maxDataLagDays,
      notificationRadiusKm: defaultConfig.notificationRadiusKm,
      authorizedDataSources: defaultConfig.authorizedDataSources.map((d) => ({ ...d })),
    });
    toast('Defaults loaded — click Save Settings to apply');
  };

  if (loading || !config) {
    return (
      <Card>
        <CardContent className="pt-6">
          <div className="h-28 bg-muted rounded animate-pulse" />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="shadow-sm">
      <CardHeader>
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Settings className="h-5 w-5 text-primary" />
              System Configuration &amp; Authorized Data Sources
            </CardTitle>
            <CardDescription className="text-xs mt-1">
              Admin-only controls for indicative alert thresholds, freshness limits, subscriber
              proximity radius, and authorized external data-source registry.
            </CardDescription>
          </div>
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            {hasUnsavedChanges && (
              <>
                <Badge className="bg-amber-500 text-black text-[11px]">Unsaved changes</Badge>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => savedConfig && setConfig(savedConfig)}
                  disabled={saving}
                >
                  <RotateCcw className="h-3.5 w-3.5 mr-1.5" />
                  Discard
                </Button>
              </>
            )}
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={handleResetDefaults}
              disabled={saving}
              className="text-xs text-muted-foreground"
            >
              Load Defaults
            </Button>
            <Button size="sm" onClick={handleSave} disabled={saving || !hasUnsavedChanges}>
              <Save className="h-4 w-4 mr-1.5" />
              {saving ? 'Saving…' : 'Save Settings'}
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-5 text-sm">
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <label className="space-y-1 block">
            <span className="text-xs font-medium">Flood Alert Threshold (0–100)</span>
            <input
              type="number"
              min={30}
              max={99}
              value={config.thresholds.flood}
              onChange={(e) =>
                setConfig({
                  ...config,
                  thresholds: { ...config.thresholds, flood: Number(e.target.value) },
                })
              }
              className="w-full px-2.5 py-1.5 text-xs rounded border bg-background font-mono"
            />
          </label>
          <label className="space-y-1 block">
            <span className="text-xs font-medium">Drought Alert Threshold (0–100)</span>
            <input
              type="number"
              min={30}
              max={99}
              value={config.thresholds.drought}
              onChange={(e) =>
                setConfig({
                  ...config,
                  thresholds: { ...config.thresholds, drought: Number(e.target.value) },
                })
              }
              className="w-full px-2.5 py-1.5 text-xs rounded border bg-background font-mono"
            />
          </label>
          <label className="space-y-1 block">
            <span className="text-xs font-medium">Max Observation Lag (days)</span>
            <input
              type="number"
              min={1}
              max={30}
              value={config.maxDataLagDays}
              onChange={(e) => setConfig({ ...config, maxDataLagDays: Number(e.target.value) })}
              className="w-full px-2.5 py-1.5 text-xs rounded border bg-background font-mono"
            />
          </label>
          <label className="space-y-1 block">
            <span className="text-xs font-medium">Notification Radius (km)</span>
            <input
              type="number"
              min={5}
              max={150}
              value={config.notificationRadiusKm}
              onChange={(e) =>
                setConfig({ ...config, notificationRadiusKm: Number(e.target.value) })
              }
              className="w-full px-2.5 py-1.5 text-xs rounded border bg-background font-mono"
            />
          </label>
        </div>

        <div className="rounded-lg border bg-muted/30 p-3 flex items-center justify-between gap-2 flex-wrap">
          <div className="text-xs">
            <strong className="text-foreground">Mandatory Analyst Review Gate:</strong>{' '}
            <span className="text-muted-foreground">
              Public notifications require authorized Analyst approval before publication.
            </span>
          </div>
          <Badge className="bg-emerald-600 text-white text-[11px]">Enforced on Server</Badge>
        </div>

        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <Database className="h-4 w-4 text-primary" />
              <span>Authorized Data Sources</span>
            </div>
            <span className="text-[11px] text-muted-foreground">
              {config.authorizedDataSources.filter((d) => d.enabled).length} of{' '}
              {config.authorizedDataSources.length} enabled
            </span>
          </div>
          <div className="space-y-2">
            {config.authorizedDataSources.map((ds, idx) => (
              <div
                key={ds.id}
                className="flex items-start justify-between gap-3 rounded-lg border p-2.5 text-xs"
              >
                <div className="flex items-start gap-2.5">
                  <Checkbox
                    id={`ds-${ds.id}`}
                    checked={ds.enabled}
                    onCheckedChange={(checked) => {
                      const next = [...config.authorizedDataSources];
                      next[idx] = { ...ds, enabled: checked === true };
                      setConfig({ ...config, authorizedDataSources: next });
                    }}
                  />
                  <div>
                    <label htmlFor={`ds-${ds.id}`} className="font-medium cursor-pointer">
                      {ds.name}
                    </label>
                    <p className="text-[11px] text-muted-foreground">
                      {ds.role} · {ds.resolution}
                    </p>
                  </div>
                </div>
                <Badge variant="outline" className="text-[10px] shrink-0">
                  {ds.license}
                </Badge>
              </div>
            ))}
          </div>
        </div>

        {config.updatedAt && (
          <p className="text-[11px] text-muted-foreground">
            Last updated {new Date(config.updatedAt).toLocaleString()}
            {config.updatedByEmail ? ` by ${config.updatedByEmail}` : ''}.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
