'use client';

import { useEffect, useState, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollText, RefreshCw, Calendar, X, Search, Download, Trash2 } from 'lucide-react';
import type { AuditLogEntry } from '@/lib/types/audit-log';
import toast from 'react-hot-toast';

function escapeCsvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function AuditLogsPanel({ refreshSignal = 0 }: { refreshSignal?: number }) {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [preset, setPreset] = useState<'all' | 'today' | '7d' | '30d' | 'custom'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [actionFilter, setActionFilter] = useState<string>('all');
  const [hideRoutineReads, setHideRoutineReads] = useState(true);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [pruning, setPruning] = useState(false);

  const handlePruneOldLogs = async () => {
    setPruning(true);
    try {
      const res = await fetch('/api/admin/maintenance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'prune_audit_logs', olderThanDays: 90 }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to prune audit logs');
      toast.success(data.message);
      fetchLogs();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Prune failed');
    } finally {
      setPruning(false);
    }
  };

  const fetchLogs = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/audit-logs?limit=200', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setLogs(data.logs ?? []);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to load audit logs');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, [refreshSignal]);

  const formatDateInput = (d: Date): string => {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const handlePreset = (p: 'all' | 'today' | '7d' | '30d') => {
    const today = new Date();
    if (p === 'all') {
      setStartDate('');
      setEndDate('');
      setPreset('all');
    } else if (p === 'today') {
      const todayStr = formatDateInput(today);
      setStartDate(todayStr);
      setEndDate(todayStr);
      setPreset('today');
    } else if (p === '7d') {
      const start = new Date();
      start.setDate(today.getDate() - 7);
      setStartDate(formatDateInput(start));
      setEndDate(formatDateInput(today));
      setPreset('7d');
    } else if (p === '30d') {
      const start = new Date();
      start.setDate(today.getDate() - 30);
      setStartDate(formatDateInput(start));
      setEndDate(formatDateInput(today));
      setPreset('30d');
    }
  };

  const actionLabel = (action: string) => {
    switch (action) {
      case 'login':
        return 'Login';
      case 'user_signup':
        return 'User Signup';
      case 'user_created':
        return 'User Created';
      case 'user_updated':
        return 'User Updated';
      case 'user_deleted':
        return 'User Deleted';
      case 'user_sessions_revoked':
        return 'Sessions Revoked';
      case 'user_role_updated':
        return 'Role Changed';
      case 'analyst_approved':
        return 'Analyst Approved';
      case 'analyst_rejected':
        return 'Analyst Rejected';
      case 'subscription_updated':
        return 'Subscription Updated';
      case 'subscription_deleted':
        return 'Subscription Deleted';
      case 'alert_created':
        return 'Alert Created';
      case 'alert_approved':
        return 'Alert Approved';
      case 'alert_rejected':
        return 'Alert Rejected';
      case 'alert_published':
        return 'Alert Published';
      case 'alert_deleted':
        return 'Alert Deleted';
      case 'scheduled_notification_dispatch':
        return 'Scheduled Dispatch';
      case 'manual_notification_dispatch':
        return 'Manual Dispatch';
      case 'system_config_updated':
        return 'Config Updated';
      case 'maintenance_action':
        return 'Maintenance';
      case 'ml_model_retrained':
        return 'ML Models Retrained';
      case 'ml_model_activated':
        return 'ML Model Switched';
      case 'national_risk_scan':
        return '30-District Scan';
      case 'report_download':
        return 'Report Download';
      case 'FETCH_USERS':
        return 'Users Viewed';
      default:
        return action.replaceAll('_', ' ');
    }
  };

  const actionColor = (action: string) => {
    switch (action) {
      case 'login':
        return 'bg-blue-100 text-blue-800 dark:bg-blue-900/60 dark:text-blue-200';
      case 'user_signup':
      case 'user_created':
      case 'analyst_approved':
      case 'alert_approved':
      case 'alert_published':
      case 'report_download':
        return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200';
      case 'user_updated':
      case 'user_role_updated':
      case 'subscription_updated':
      case 'system_config_updated':
      case 'maintenance_action':
      case 'ml_model_retrained':
      case 'ml_model_activated':
      case 'national_risk_scan':
        return 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/60 dark:text-indigo-200';
      case 'alert_created':
      case 'scheduled_notification_dispatch':
      case 'manual_notification_dispatch':
      case 'user_sessions_revoked':
        return 'bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200';
      case 'user_deleted':
      case 'subscription_deleted':
      case 'analyst_rejected':
      case 'alert_rejected':
      case 'alert_deleted':
        return 'bg-red-100 text-red-800 dark:bg-red-900/60 dark:text-red-200';
      default:
        return 'bg-muted text-muted-foreground';
    }
  };

  const distinctActions = useMemo(() => {
    const set = new Set<string>();
    for (const log of logs) {
      if (log.action) set.add(log.action);
    }
    return Array.from(set).sort();
  }, [logs]);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return logs.filter((log) => {
      if (hideRoutineReads && actionFilter !== 'FETCH_USERS' && log.action === 'FETCH_USERS') {
        return false;
      }
      if (actionFilter !== 'all' && log.action !== actionFilter) {
        return false;
      }
      if (q) {
        const hay = `${log.user ?? ''} ${log.action ?? ''} ${log.details ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      const raw = log.timestamp;
      if (!raw) return true;
      const logDate = new Date(raw);
      if (isNaN(logDate.getTime())) return true;

      if (startDate) {
        const start = new Date(`${startDate}T00:00:00`);
        if (logDate < start) return false;
      }

      if (endDate) {
        const end = new Date(`${endDate}T23:59:59.999`);
        if (logDate > end) return false;
      }

      return true;
    });
  }, [logs, startDate, endDate, searchQuery, actionFilter, hideRoutineReads]);

  const handleExportCsv = () => {
    if (filteredLogs.length === 0) {
      toast.error('No logs to export');
      return;
    }
    const header = ['Timestamp', 'User', 'Action', 'Details'].join(',');
    const rows = filteredLogs.map((log) =>
      [
        escapeCsvCell(log.timestamp ?? ''),
        escapeCsvCell(log.user ?? ''),
        escapeCsvCell(actionLabel(log.action)),
        escapeCsvCell(log.details ?? ''),
      ].join(',')
    );
    const csv = [header, ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `isi-audit-logs-${formatDateInput(new Date())}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${filteredLogs.length} audit log events`);
  };

  const hasFilters =
    Boolean(startDate || endDate || searchQuery.trim()) || actionFilter !== 'all';

  return (
    <Card className="shadow-sm">
      <CardHeader>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <CardTitle className="flex items-center gap-2 text-base">
              <ScrollText className="h-5 w-5 text-indigo-500 shrink-0" />
              Audit Logs
            </CardTitle>
            <CardDescription className="text-xs mt-1">
              Logins, account edits, role changes, alert reviews, config updates, and report exports.
            </CardDescription>
          </div>
          <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
            <Button
              variant="outline"
              size="sm"
              onClick={handlePruneOldLogs}
              disabled={loading || pruning}
              className="text-destructive hover:text-destructive"
              title="Delete audit logs older than 90 days"
            >
              <Trash2 className="h-3.5 w-3.5 mr-1.5" />
              {pruning ? 'Pruning…' : 'Prune >90d'}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleExportCsv}
              disabled={loading || filteredLogs.length === 0}
              title="Export filtered logs to CSV"
            >
              <Download className="h-3.5 w-3.5 mr-1.5" />
              CSV
            </Button>
            <Button variant="outline" size="sm" onClick={fetchLogs} disabled={loading}>
              <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
          </div>
        </div>
        <div className="flex gap-2 pt-2 items-center flex-wrap">
          <Badge variant="outline">{logs.length} recorded events</Badge>
          <Badge variant="secondary" className="text-xs">
            Showing {filteredLogs.length}
          </Badge>
          <button
            type="button"
            onClick={() => setHideRoutineReads((v) => !v)}
            className="text-xs text-muted-foreground hover:text-foreground underline underline-offset-2 ml-auto"
          >
            {hideRoutineReads ? 'Show routine views' : 'Hide routine views'}
          </button>
        </div>
      </CardHeader>

      <CardContent className="space-y-3">
        {/* Search & Action Filter Row */}
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              placeholder="Search user or details..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-8 pl-8 text-xs"
            />
          </div>
          <select
            aria-label="Filter by audit action"
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="h-8 rounded-md border border-input bg-background px-2.5 text-xs"
          >
            <option value="all">All Actions</option>
            {distinctActions.map((act) => (
              <option key={act} value={act}>
                {actionLabel(act)}
              </option>
            ))}
          </select>
        </div>

        {/* Clean 2-Row Date Filter Bar */}
        <div className="space-y-2 p-2.5 bg-muted/40 rounded-lg border text-xs">
          <div className="flex items-center gap-1.5 flex-wrap">
            <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
            <span className="font-medium text-muted-foreground mr-1">Range:</span>
            {(['all', 'today', '7d', '30d'] as const).map((p) => (
              <Button
                key={p}
                type="button"
                variant={preset === p ? 'default' : 'outline'}
                size="sm"
                onClick={() => handlePreset(p)}
                className="h-6 text-xs px-2.5 py-0"
              >
                {p === 'all' ? 'All' : p === 'today' ? 'Today' : p === '7d' ? '7 Days' : '30 Days'}
              </Button>
            ))}
            {hasFilters && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  handlePreset('all');
                  setSearchQuery('');
                  setActionFilter('all');
                }}
                className="h-6 px-2 text-xs text-muted-foreground hover:text-foreground ml-auto"
              >
                <X className="h-3 w-3 mr-1" />
                Clear
              </Button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="flex items-center gap-1.5">
              <span className="text-muted-foreground shrink-0">From</span>
              <Input
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setPreset('custom');
                }}
                className="h-7 text-xs px-2 py-0 bg-background"
                aria-label="Start date filter"
              />
            </label>
            <label className="flex items-center gap-1.5">
              <span className="text-muted-foreground shrink-0">To</span>
              <Input
                type="date"
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setPreset('custom');
                }}
                className="h-7 text-xs px-2 py-0 bg-background"
                aria-label="End date filter"
              />
            </label>
          </div>
        </div>

        {loading ? (
          <div className="space-y-2">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-10 bg-muted rounded animate-pulse" />
            ))}
          </div>
        ) : logs.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-6">No audit logs yet.</p>
        ) : filteredLogs.length === 0 ? (
          <div className="text-center py-8 space-y-3 border rounded-md">
            <p className="text-sm text-muted-foreground">No logs match your current filters.</p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                handlePreset('all');
                setSearchQuery('');
                setActionFilter('all');
                setHideRoutineReads(false);
              }}
            >
              Reset Filters
            </Button>
          </div>
        ) : (
          <div className="max-h-[420px] overflow-auto rounded-md border">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-card z-10 border-b">
                <tr className="text-xs text-muted-foreground">
                  <th className="text-left p-2 font-medium bg-card whitespace-nowrap">Timestamp</th>
                  <th className="text-left p-2 font-medium bg-card">User</th>
                  <th className="text-left p-2 font-medium bg-card whitespace-nowrap">Action</th>
                  <th className="text-left p-2 font-medium bg-card">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filteredLogs.map((log) => {
                  const isExpanded = expandedId === log.id;
                  return (
                    <tr
                      key={log.id}
                      onClick={() => setExpandedId(isExpanded ? null : log.id)}
                      className="hover:bg-muted/30 cursor-pointer align-top"
                      title="Click row to expand or collapse details"
                    >
                      <td className="p-2 text-xs whitespace-nowrap text-muted-foreground">
                        {new Date(log.timestamp).toLocaleString()}
                      </td>
                      <td className="p-2 text-xs whitespace-nowrap">{log.user}</td>
                      <td className="p-2 whitespace-nowrap">
                        <Badge className={`text-[11px] font-medium ${actionColor(log.action)}`}>
                          {actionLabel(log.action)}
                        </Badge>
                      </td>
                      <td
                        className={`p-2 text-xs text-muted-foreground ${
                          isExpanded ? 'whitespace-normal break-words' : 'max-w-[220px] truncate'
                        }`}
                      >
                        {log.details || '—'}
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
  );
}
