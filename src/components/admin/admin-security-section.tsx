'use client';

import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  Shield,
  Database,
  Mail,
  Bot,
  Satellite,
  Mountain,
  Map as MapIcon,
  Clock,
  FileSpreadsheet,
  LogOut,
  Trash2,
  Send,
  Unlock,
  Loader2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import type { MaintenanceTelemetry } from './types';

interface AdminSecuritySectionProps {
  telemetry: MaintenanceTelemetry | null;
  currentAdminEmail: string;
  onRefresh: () => void;
}

export function AdminSecuritySection({
  telemetry,
  currentAdminEmail,
  onRefresh,
}: AdminSecuritySectionProps) {
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [testEmailTarget, setTestEmailTarget] = useState(currentAdminEmail);

  const runAction = async (
    key: string,
    payload: Record<string, unknown>
  ) => {
    setBusyAction(key);
    try {
      const res = await fetch('/api/admin/maintenance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Operation failed');
      toast.success(data.message || 'Done');
      onRefresh();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Operation failed');
    } finally {
      setBusyAction(null);
    }
  };

  const svc = telemetry?.services;
  const serviceCards = [
    {
      name: 'PostgreSQL Database',
      desc: svc?.database.connected
        ? `Connected · ${svc.database.latencyMs} ms`
        : 'Checking connectivity',
      ok: Boolean(svc?.database.connected),
      okLabel: 'Connected',
      badLabel: 'Offline',
      icon: Database,
    },
    {
      name: svc?.email.provider ?? 'Email Transport',
      desc: 'OTP login challenges & alert emails',
      ok: Boolean(svc?.email.configured),
      okLabel: 'Configured',
      badLabel: 'Not Configured',
      icon: Mail,
    },
    {
      name: 'Anthropic Claude AI',
      desc: 'AI Chat & Global Climate Assistant',
      ok: Boolean(svc?.anthropicAi.configured),
      okLabel: 'Configured',
      badLabel: 'Not Configured',
      icon: Bot,
    },
    {
      name: 'Sentinel Hub OAuth',
      desc: 'Optical NDVI, NDWI & NDMI imagery',
      ok: Boolean(svc?.sentinelHub.configured),
      okLabel: 'Configured',
      badLabel: 'Not Configured',
      icon: Satellite,
    },
    {
      name: 'OpenTopography DEM',
      desc: 'Server terrain elevation proxy',
      ok: Boolean(svc?.openTopography.configured),
      okLabel: 'Configured',
      badLabel: 'Not Configured',
      icon: Mountain,
    },
    {
      name: 'Mapbox GL Tiles',
      desc: 'Interactive Rwanda GIS basemaps',
      ok: Boolean(svc?.mapbox.configured),
      okLabel: 'Configured',
      badLabel: 'Not Configured',
      icon: MapIcon,
    },
    {
      name: 'Cron Dispatch Auth',
      desc: 'Scheduled notification webhook guard',
      ok: Boolean(svc?.cronScheduler.configured),
      okLabel: 'Configured',
      badLabel: 'Not Configured',
      icon: Clock,
    },
    {
      name: 'Google Sheets Sync',
      desc: 'Optional external subscription backend',
      ok: Boolean(svc?.googleSheets.configured),
      okLabel: 'Configured',
      badLabel: 'PostgreSQL Mode',
      icon: FileSpreadsheet,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Full Service Diagnostics Grid */}
      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Shield className="h-5 w-5 text-emerald-500" />
            Service Integrations &amp; Live Diagnostics
          </CardTitle>
          <CardDescription className="text-xs">
            Server-verified configuration status for all backend dependencies (booleans only; no secrets exposed).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            {serviceCards.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.name}
                  className="rounded-lg border bg-muted/30 p-3 flex items-start justify-between gap-2"
                >
                  <div className="flex items-start gap-2 min-w-0">
                    <Icon className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="font-medium text-foreground truncate">{item.name}</p>
                      <p className="text-[11px] text-muted-foreground">{item.desc}</p>
                    </div>
                  </div>
                  <Badge
                    variant="outline"
                    className={
                      item.ok
                        ? 'text-emerald-500 border-emerald-500/40 bg-emerald-500/10 shrink-0 text-[10px]'
                        : 'text-amber-500 border-amber-500/40 bg-amber-500/10 shrink-0 text-[10px]'
                    }
                  >
                    {item.ok ? item.okLabel : item.badLabel}
                  </Badge>
                </div>
              );
            })}
          </div>

          {/* Diagnostic Test Email Sender */}
          <div className="rounded-lg border bg-muted/30 p-3.5 flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold">Live SMTP Delivery Test</p>
              <p className="text-[11px] text-muted-foreground">
                Send a real diagnostic email through the configured mail transport to verify OTP and alert delivery.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Input
                type="email"
                value={testEmailTarget}
                onChange={(e) => setTestEmailTarget(e.target.value)}
                placeholder="admin@isi.rw"
                className="h-8 text-xs w-56"
              />
              <Button
                size="sm"
                className="h-8 text-xs shrink-0"
                disabled={busyAction === 'send_test_email'}
                onClick={() =>
                  runAction('send_test_email', {
                    action: 'send_test_email',
                    toEmail: testEmailTarget,
                  })
                }
              >
                {busyAction === 'send_test_email' ? (
                  <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5 mr-1.5" />
                )}
                Send Test Email
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Rate Limits Lockout Reset */}
      <Card className="shadow-sm">
        <CardHeader>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Unlock className="h-5 w-5 text-amber-500" />
                Rate-Limit Buckets &amp; Lockouts
              </CardTitle>
              <CardDescription className="text-xs mt-1">
                Active rate-limit buckets in <code>security_rate_limits</code>:{' '}
                <strong>{telemetry?.rateLimits.active ?? 0}</strong> active /{' '}
                <strong>{telemetry?.rateLimits.total ?? 0}</strong> total. Clear to unblock locked-out accounts (HTTP 429).
              </CardDescription>
            </div>
            <Button
              size="sm"
              variant="outline"
              className="h-8 text-xs shrink-0"
              disabled={busyAction === 'clear_rate_limits'}
              onClick={() => runAction('clear_rate_limits', { action: 'clear_rate_limits' })}
            >
              <Unlock className="h-3.5 w-3.5 mr-1.5" />
              Clear All Rate Limits
            </Button>
          </div>
        </CardHeader>
      </Card>

      {/* Active Sessions Viewer */}
      <Card className="shadow-sm">
        <CardHeader>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <LogOut className="h-5 w-5 text-indigo-500" />
                Active Auth Sessions ({telemetry?.sessions.length ?? 0})
              </CardTitle>
              <CardDescription className="text-xs mt-1">
                Live browser sessions and pending OTP login challenges in <code>auth_sessions</code>.
              </CardDescription>
            </div>
            <Button
              size="sm"
              variant="outline"
              className="h-8 text-xs shrink-0"
              disabled={busyAction === 'purge_expired_sessions'}
              onClick={() =>
                runAction('purge_expired_sessions', { action: 'purge_expired_sessions' })
              }
            >
              <Trash2 className="h-3.5 w-3.5 mr-1.5" />
              Purge Expired Sessions
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {!telemetry || telemetry.sessions.length === 0 ? (
            <div className="p-8 text-center text-sm text-muted-foreground border-t">
              No active sessions found.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left border-t">
                <thead className="bg-muted/30 text-muted-foreground uppercase text-xs">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">User</th>
                    <th className="px-4 py-2.5 font-semibold">Role</th>
                    <th className="px-4 py-2.5 font-semibold">Type</th>
                    <th className="px-4 py-2.5 font-semibold">Expires At</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {telemetry.sessions.map((s) => (
                    <tr key={s.sessionId} className="hover:bg-muted/30">
                      <td className="px-4 py-2.5 text-xs">
                        <div className="font-medium text-foreground">{s.name}</div>
                        <div className="text-muted-foreground">{s.email}</div>
                      </td>
                      <td className="px-4 py-2.5 text-xs capitalize whitespace-nowrap">{s.role}</td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        {s.isChallenge ? (
                          <Badge className="bg-amber-500 text-black text-[11px]">
                            OTP Challenge ({s.attempts}/5)
                          </Badge>
                        ) : (
                          <Badge
                            variant="outline"
                            className="text-emerald-500 border-emerald-500/40 bg-emerald-500/10 text-[11px]"
                          >
                            Active Session
                          </Badge>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-muted-foreground whitespace-nowrap">
                        {s.expiresAt ? new Date(s.expiresAt).toLocaleString() : '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        {s.isCurrentUser ? (
                          <Badge variant="secondary" className="text-[11px]">
                            Current Admin
                          </Badge>
                        ) : (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2.5 text-xs text-destructive hover:text-destructive"
                            disabled={busyAction === `revoke:${s.sessionId}`}
                            onClick={() =>
                              runAction(`revoke:${s.sessionId}`, {
                                action: 'revoke_session',
                                sessionId: s.sessionId,
                              })
                            }
                          >
                            Revoke
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
