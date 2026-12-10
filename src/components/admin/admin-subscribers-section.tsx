'use client';

import { useMemo, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  BellRing,
  Search,
  CheckCircle2,
  PauseCircle,
  Trash2,
  MailCheck,
  AlertTriangle,
  MapPin,
} from 'lucide-react';
import toast from 'react-hot-toast';
import type { AdminSubscriptionRow, DeliveryLogRow, MaintenanceTelemetry } from './types';

interface AdminSubscribersSectionProps {
  subscriptions: AdminSubscriptionRow[];
  loading: boolean;
  deliveries: DeliveryLogRow[];
  deliveryTotals?: MaintenanceTelemetry['deliveryTotals'];
  onRefresh: () => void;
}

export function AdminSubscribersSection({
  subscriptions,
  loading,
  deliveries,
  deliveryTotals,
  onRefresh,
}: AdminSubscribersSectionProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'pending'>('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return subscriptions.filter((sub) => {
      if (statusFilter === 'active' && !sub.isActive) return false;
      if (statusFilter === 'pending' && sub.isActive) return false;
      if (q) {
        const hay = `${sub.email} ${sub.location ?? ''} ${sub.district ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [subscriptions, search, statusFilter]);

  const mutateSubscription = async (
    id: string,
    payload: { action: 'activate' | 'deactivate' | 'set_frequency'; frequency?: string }
  ) => {
    setBusyId(id);
    try {
      const res = await fetch('/api/admin/subscriptions', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, ...payload }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update subscription');
      toast.success(data.message);
      onRefresh();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Update failed');
    } finally {
      setBusyId(null);
    }
  };

  const deleteSub = async (sub: AdminSubscriptionRow) => {
    setBusyId(sub.id);
    try {
      const res = await fetch('/api/admin/subscriptions', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: sub.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to delete subscription');
      toast.success(data.message);
      onRefresh();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Delete failed');
    } finally {
      setBusyId(null);
    }
  };

  const deliveryStatusBadge = (status: string) => {
    switch (status) {
      case 'sent':
        return (
          <Badge variant="outline" className="text-emerald-500 border-emerald-500/40 bg-emerald-500/10">
            Sent
          </Badge>
        );
      case 'failed':
        return <Badge variant="destructive">Failed</Badge>;
      case 'skipped_duplicate':
        return <Badge variant="secondary">Duplicate Skipped</Badge>;
      default:
        return <Badge variant="outline">{status.replaceAll('_', ' ')}</Badge>;
    }
  };

  return (
    <div className="space-y-6">
      {/* Alert Subscriptions Table */}
      <Card className="shadow-sm">
        <CardHeader className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <BellRing className="h-5 w-5 text-indigo-500" />
                Alert Subscriptions ({subscriptions.length})
              </CardTitle>
              <CardDescription className="text-xs mt-1">
                Verify pending subscribers, adjust notification cadence, pause delivery, or remove test entries.
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="text-emerald-500 border-emerald-500/40">
                {subscriptions.filter((s) => s.isActive).length} active
              </Badge>
              <Badge className="bg-amber-500 text-black">
                {subscriptions.filter((s) => !s.isActive).length} pending
              </Badge>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search subscriber email, location, or district..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9 h-9 text-sm"
              />
            </div>
            <select
              aria-label="Filter subscriptions by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
              className="h-9 rounded-md border border-input bg-background px-3 text-xs font-medium"
            >
              <option value="all">All Subscribers</option>
              <option value="active">Verified Active</option>
              <option value="pending">Pending / Inactive</option>
            </select>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {loading ? (
            <div className="p-6 space-y-2">
              <div className="h-8 bg-muted rounded animate-pulse" />
              <div className="h-8 bg-muted rounded animate-pulse" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-8 text-center text-sm text-muted-foreground border-t">
              No subscriptions found.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left border-t">
                <thead className="bg-muted/30 text-muted-foreground uppercase text-xs">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Email</th>
                    <th className="px-4 py-3 font-semibold">Location / Coordinates</th>
                    <th className="px-4 py-3 font-semibold">Cadence</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold">Last Notified</th>
                    <th className="px-4 py-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {filtered.map((sub) => {
                    const isBusy = busyId === sub.id;
                    const freq = sub.preferences?.frequency ?? 'immediate';
                    return (
                      <tr key={sub.id} className="hover:bg-muted/40">
                        <td className="px-4 py-3 font-medium whitespace-nowrap">{sub.email}</td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">
                          <div className="flex items-center gap-1.5">
                            <MapPin className="h-3.5 w-3.5 shrink-0 text-primary/70" />
                            <span>
                              {sub.location || sub.district || 'Custom point'} (
                              {sub.lat.toFixed(3)}, {sub.lon.toFixed(3)})
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <select
                            aria-label={`Cadence for ${sub.email}`}
                            value={freq}
                            disabled={isBusy}
                            onChange={(e) =>
                              mutateSubscription(sub.id, {
                                action: 'set_frequency',
                                frequency: e.target.value,
                              })
                            }
                            className="h-7 rounded border border-input bg-background px-2 text-xs"
                          >
                            <option value="immediate">Immediate</option>
                            <option value="daily">Daily</option>
                            <option value="weekly">Weekly</option>
                          </select>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {sub.isActive ? (
                            <Badge
                              variant="outline"
                              className="text-emerald-500 border-emerald-500/40 bg-emerald-500/10"
                            >
                              Active
                            </Badge>
                          ) : (
                            <Badge className="bg-amber-500 text-black">Pending</Badge>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs text-muted-foreground whitespace-nowrap">
                          {sub.lastNotified ? new Date(sub.lastNotified).toLocaleString() : 'Never'}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            {sub.isActive ? (
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 px-2 text-xs"
                                disabled={isBusy}
                                onClick={() => mutateSubscription(sub.id, { action: 'deactivate' })}
                              >
                                <PauseCircle className="h-3.5 w-3.5 mr-1" />
                                Pause
                              </Button>
                            ) : (
                              <Button
                                size="sm"
                                variant="default"
                                className="h-7 px-2 text-xs"
                                disabled={isBusy}
                                onClick={() => mutateSubscription(sub.id, { action: 'activate' })}
                              >
                                <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                                Verify &amp; Activate
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive"
                              disabled={isBusy}
                              onClick={() => deleteSub(sub)}
                              title={`Delete subscription for ${sub.email}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Notification Deliveries Log */}
      <Card className="shadow-sm">
        <CardHeader>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <MailCheck className="h-5 w-5 text-emerald-500" />
                Notification Delivery History
              </CardTitle>
              <CardDescription className="text-xs mt-1">
                Recorded delivery attempts from <code>notification_deliveries</code>, including SMTP errors and duplicate suppression.
              </CardDescription>
            </div>
            {deliveryTotals && (
              <div className="flex flex-wrap gap-1.5">
                <Badge variant="outline" className="text-emerald-500 border-emerald-500/40">
                  {deliveryTotals.sent} sent
                </Badge>
                <Badge variant={deliveryTotals.failed > 0 ? 'destructive' : 'outline'}>
                  {deliveryTotals.failed} failed
                </Badge>
                <Badge variant="secondary">
                  {deliveryTotals.skippedDuplicate} dup skipped
                </Badge>
              </div>
            )}
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {deliveries.length === 0 ? (
            <div className="p-8 text-center text-sm text-muted-foreground border-t">
              No notification deliveries have been logged yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left border-t">
                <thead className="bg-muted/30 text-muted-foreground uppercase text-xs">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Attempted</th>
                    <th className="px-4 py-2.5 font-semibold">Recipient</th>
                    <th className="px-4 py-2.5 font-semibold">Alert</th>
                    <th className="px-4 py-2.5 font-semibold">Status</th>
                    <th className="px-4 py-2.5 font-semibold">Error / Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {deliveries.map((d) => (
                    <tr key={d.id} className="hover:bg-muted/30">
                      <td className="px-4 py-2.5 text-xs text-muted-foreground whitespace-nowrap">
                        {d.attemptedAt ? new Date(d.attemptedAt).toLocaleString() : '—'}
                      </td>
                      <td className="px-4 py-2.5 text-xs font-medium whitespace-nowrap">
                        {d.recipientEmail}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-muted-foreground whitespace-nowrap capitalize">
                        {d.hazardType || 'alert'}
                        {d.district ? ` · ${d.district}` : ''}
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        {deliveryStatusBadge(d.status)}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-muted-foreground">
                        {d.errorMessage ? (
                          <span className="text-destructive flex items-center gap-1">
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                            {d.errorMessage}
                          </span>
                        ) : (
                          '—'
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
