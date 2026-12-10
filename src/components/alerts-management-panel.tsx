'use client';

import { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  AlertTriangle,
  Droplets,
  RefreshCw,
  Check,
  Trash2,
  CheckCircle2,
  XCircle,
  Send,
} from 'lucide-react';
import type { AlertReviewStatus, RiskAlert } from '@/lib/types/alerts';
import { useAuthStore } from '@/lib/store/auth-store';
import { canDeleteAlerts, canReviewAlerts } from '@/lib/auth/permissions';
import toast from 'react-hot-toast';

function reviewStatusBadge(status: AlertReviewStatus) {
  switch (status) {
    case 'pending_review':
      return <Badge className="bg-amber-500 text-black text-xs">Pending Analyst Review</Badge>;
    case 'approved':
      return <Badge className="bg-blue-600 text-white text-xs">Approved (Ready to Publish)</Badge>;
    case 'published':
      return <Badge className="bg-emerald-600 text-white text-xs">Published</Badge>;
    case 'rejected':
      return <Badge variant="destructive" className="text-xs">Rejected</Badge>;
  }
}

export function AlertsManagementPanel({ refreshSignal = 0 }: { refreshSignal?: number }) {
  const [alerts, setAlerts] = useState<RiskAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notesById, setNotesById] = useState<Record<string, string>>({});
  const [statusFilter, setStatusFilter] = useState<'all' | AlertReviewStatus>('all');
  const user = useAuthStore((s) => s.user);
  const canReview = canReviewAlerts(user?.role);
  const canDelete = canDeleteAlerts(user?.role);

  const fetchAlerts = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/alerts', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setAlerts(data.alerts ?? []);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to load alerts');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAlerts();
  }, [refreshSignal]);

  const handleReview = async (alertId: string, decision: 'approve' | 'reject') => {
    setBusyId(alertId);
    try {
      const res = await fetch('/api/alerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: decision,
          alertId,
          reviewNotes: notesById[alertId] || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `Failed to ${decision} alert`);
      setAlerts((prev) => prev.map((a) => (a.id === alertId ? data.alert : a)));
      toast.success(decision === 'approve' ? 'Alert approved for publication' : 'Alert rejected');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Review action failed');
    } finally {
      setBusyId(null);
    }
  };

  const handlePublish = async (alertId: string) => {
    setBusyId(alertId);
    try {
      const res = await fetch('/api/alerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'publish', alertId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to publish notification');
      const d = data.delivery;
      setAlerts((prev) =>
        prev.map((a) =>
          a.id === alertId
            ? {
                ...data.alert,
                deliverySummary: d ?? a.deliverySummary,
              }
            : a
        )
      );
      toast.success(
        `Published advisory · sent: ${d?.sent ?? 0}, failed: ${d?.failed ?? 0}, skipped dup: ${d?.skippedDuplicate ?? 0}`
      );
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to publish notification');
    } finally {
      setBusyId(null);
    }
  };

  const handleAcknowledge = async (alertId: string) => {
    setBusyId(alertId);
    try {
      const res = await fetch('/api/alerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'acknowledge', alertId }),
      });
      if (!res.ok) throw new Error('Failed to acknowledge');
      setAlerts((prev) =>
        prev.map((a) => (a.id === alertId ? { ...a, acknowledged: true } : a))
      );
      toast.success('Alert acknowledged');
    } catch {
      toast.error('Failed to acknowledge alert');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (alertId: string) => {
    setBusyId(alertId);
    try {
      const res = await fetch('/api/alerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete', alertId }),
      });
      if (!res.ok) throw new Error('Failed to delete');
      setAlerts((prev) => prev.filter((a) => a.id !== alertId));
      toast.success('Alert removed');
    } catch {
      toast.error('Failed to delete alert');
    } finally {
      setBusyId(null);
    }
  };

  const pendingCount = alerts.filter((a) => a.reviewStatus === 'pending_review').length;
  const approvedCount = alerts.filter((a) => a.reviewStatus === 'approved').length;
  const publishedCount = alerts.filter((a) => a.reviewStatus === 'published').length;
  const visibleAlerts =
    statusFilter === 'all' ? alerts : alerts.filter((a) => a.reviewStatus === statusFilter);

  return (
    <Card className="shadow-sm">
      <CardHeader>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <CardTitle className="flex items-center gap-2 text-base">
              <AlertTriangle className="h-5 w-5 text-amber-500 shrink-0" />
              Analyst Notification Review &amp; Approval Queue
            </CardTitle>
            <CardDescription className="text-xs mt-1">
              Indicative risk alerts generated from valid assessments or experimental predictions require
              authorized Analyst review and approval before public publication or email delivery.
            </CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={fetchAlerts} disabled={loading} className="shrink-0">
            <RefreshCw className={`h-4 w-4 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
        <div className="flex gap-2 pt-2 flex-wrap">
          <button type="button" onClick={() => setStatusFilter(statusFilter === 'pending_review' ? 'all' : 'pending_review')}>
            <Badge className={`bg-amber-500 text-black cursor-pointer ${statusFilter === 'pending_review' ? 'ring-2 ring-amber-300' : ''}`}>
              {pendingCount} pending review
            </Badge>
          </button>
          <button type="button" onClick={() => setStatusFilter(statusFilter === 'approved' ? 'all' : 'approved')}>
            <Badge className={`bg-blue-600 text-white cursor-pointer ${statusFilter === 'approved' ? 'ring-2 ring-blue-300' : ''}`}>
              {approvedCount} approved
            </Badge>
          </button>
          <button type="button" onClick={() => setStatusFilter(statusFilter === 'published' ? 'all' : 'published')}>
            <Badge className={`bg-emerald-600 text-white cursor-pointer ${statusFilter === 'published' ? 'ring-2 ring-emerald-300' : ''}`}>
              {publishedCount} published
            </Badge>
          </button>
          <button type="button" onClick={() => setStatusFilter('all')}>
            <Badge variant={statusFilter === 'all' ? 'secondary' : 'outline'} className="cursor-pointer">
              {alerts.length} total
            </Badge>
          </button>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="space-y-2">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-20 bg-muted rounded animate-pulse" />
            ))}
          </div>
        ) : alerts.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-6">
            No candidate environmental alerts recorded yet. Alerts are queued automatically when valid,
            non-stale flood or drought indicators exceed the configured thresholds.
          </p>
        ) : visibleAlerts.length === 0 ? (
          <div className="text-center py-6 space-y-2">
            <p className="text-sm text-muted-foreground">No alerts match the selected status filter.</p>
            <Button size="sm" variant="outline" onClick={() => setStatusFilter('all')}>
              Show All Alerts
            </Button>
          </div>
        ) : (
          <div className="space-y-3 max-h-[520px] overflow-y-auto pr-1">
            {visibleAlerts.map((alert) => {
              const isBusy = busyId === alert.id;
              return (
                <div
                  key={alert.id}
                  className={`p-3.5 rounded-lg border text-sm space-y-2.5 ${
                    alert.reviewStatus === 'rejected'
                      ? 'opacity-65 bg-muted/30'
                      : 'bg-background'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      {alert.type === 'flood' ? (
                        <Droplets className="h-4 w-4 text-blue-600 shrink-0 mt-0.5" />
                      ) : (
                        <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-semibold capitalize">
                            {alert.type} — {alert.score}/100
                          </span>
                          {reviewStatusBadge(alert.reviewStatus)}
                          <Badge variant="secondary" className="text-[11px]">
                            {alert.analysisType === 'prediction'
                              ? `Future Prediction${alert.horizonDays ? ` (${alert.horizonDays}d)` : ''}`
                              : 'Current Assessment'}
                          </Badge>
                          <Badge
                            variant={alert.severity === 'critical' ? 'destructive' : 'outline'}
                            className="text-[11px]"
                          >
                            {alert.severity}
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground mt-1">{alert.message}</p>
                        <p className="text-[11px] text-muted-foreground mt-1 font-mono">
                          Created {new Date(alert.createdAt).toLocaleString()}
                          {alert.method ? ` · ${alert.method}` : ''}
                          {alert.analysisId ? ` · analysis #${alert.analysisId}` : ''}
                          {alert.targetWindow
                            ? ` · target ${alert.targetWindow.from}..${alert.targetWindow.to}`
                            : alert.dataFreshnessAsOf
                              ? ` · obs through ${alert.dataFreshnessAsOf}`
                              : ''}
                        </p>
                        {alert.reviewedByEmail && (
                          <p className="text-[11px] text-muted-foreground mt-0.5">
                            Reviewed by <strong className="text-foreground">{alert.reviewedByEmail}</strong>
                            {alert.reviewedAt ? ` on ${new Date(alert.reviewedAt).toLocaleString()}` : ''}
                            {alert.reviewNotes ? ` — "${alert.reviewNotes}"` : ''}
                          </p>
                        )}
                        {alert.deliverySummary &&
                          (alert.reviewStatus === 'published' ||
                            alert.deliverySummary.sent + alert.deliverySummary.failed > 0) && (
                            <p className="text-[11px] text-muted-foreground mt-0.5 font-mono">
                              Delivery status: sent={alert.deliverySummary.sent}, failed=
                              {alert.deliverySummary.failed}, skipped_dup=
                              {alert.deliverySummary.skippedDuplicate}, ineligible=
                              {alert.deliverySummary.skippedIneligible}
                            </p>
                          )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {!alert.acknowledged && canReview && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 w-7 p-0"
                          title="Acknowledge"
                          disabled={isBusy}
                          onClick={() => handleAcknowledge(alert.id)}
                        >
                          <Check className="h-3.5 w-3.5" />
                        </Button>
                      )}
                      {canDelete && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 w-7 p-0 text-destructive"
                          title="Delete (Admin only)"
                          disabled={isBusy}
                          onClick={() => handleDelete(alert.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  </div>

                  {/* Analyst Review & Publication Controls */}
                  {canReview && alert.reviewStatus === 'pending_review' && (
                    <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t">
                      <input
                        type="text"
                        value={notesById[alert.id] ?? ''}
                        onChange={(e) =>
                          setNotesById((prev) => ({ ...prev, [alert.id]: e.target.value }))
                        }
                        placeholder="Optional analyst review note (sources checked, local context)…"
                        className="flex-1 text-xs px-2.5 py-1.5 rounded border bg-background"
                        maxLength={500}
                      />
                      <div className="flex gap-1.5">
                        <Button
                          size="sm"
                          className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                          disabled={isBusy}
                          onClick={() => handleReview(alert.id, 'approve')}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                          Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 text-xs text-destructive border-destructive/40"
                          disabled={isBusy}
                          onClick={() => handleReview(alert.id, 'reject')}
                        >
                          <XCircle className="h-3.5 w-3.5 mr-1" />
                          Reject
                        </Button>
                      </div>
                    </div>
                  )}

                  {canReview && alert.reviewStatus === 'approved' && (
                    <div className="flex items-center justify-between gap-2 pt-2 border-t flex-wrap">
                      <span className="text-[11px] text-muted-foreground">
                        Ready to publish to Public Advisories and eligible verified email subscribers.
                      </span>
                      <Button
                        size="sm"
                        className="h-8 text-xs"
                        disabled={isBusy}
                        onClick={() => handlePublish(alert.id)}
                      >
                        <Send className="h-3.5 w-3.5 mr-1.5" />
                        Publish &amp; Deliver
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
