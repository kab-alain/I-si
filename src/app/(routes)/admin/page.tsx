'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Navigation } from '@/components/navigation';
import { AuthGuard } from '@/components/auth-guard';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Users,
  BellRing,
  Activity,
  RefreshCw,
  AlertTriangle,
  Database,
  Mail,
  Bot,
  Satellite,
  ArrowRight,
  Send,
  Loader2,
  Shield,
} from 'lucide-react';
import { AlertsManagementPanel } from '@/components/alerts-management-panel';
import { AuditLogsPanel } from '@/components/audit-logs-panel';
import { AdminConfigPanel } from '@/components/admin-config-panel';
import { ModelPerformancePanel } from '@/components/model-performance-panel';
import { NationalRiskSummaryPanel } from '@/components/national-risk-summary-panel';
import { AdminSidebar, ADMIN_SECTION_TITLES } from '@/components/admin/admin-sidebar';
import { AdminUsersSection } from '@/components/admin/admin-users-section';
import { AdminSubscribersSection } from '@/components/admin/admin-subscribers-section';
import { AdminDataSection } from '@/components/admin/admin-data-section';
import { AdminSecuritySection } from '@/components/admin/admin-security-section';
import type {
  AdminSectionId,
  AdminSubscriptionRow,
  MaintenanceTelemetry,
  SubscriptionStats,
  UserRecord,
} from '@/components/admin/types';
import { useAuthStore } from '@/lib/store/auth-store';
import toast from 'react-hot-toast';

const VALID_SECTIONS: readonly AdminSectionId[] = [
  'overview',
  'users',
  'subscribers',
  'alerts',
  'models',
  'data',
  'config',
  'security',
  'audit',
];

export default function AdminPage() {
  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Navigation />

      <AuthGuard allowedRoles={['admin']}>
        <AdminConsoleShell />
      </AuthGuard>
    </div>
  );
}

function AdminConsoleShell() {
  const currentUser = useAuthStore((s) => s.user);
  const [activeSection, setActiveSection] = useState<AdminSectionId>('overview');

  const [users, setUsers] = useState<UserRecord[]>([]);
  const [stats, setStats] = useState<SubscriptionStats | null>(null);
  const [pendingAlertsCount, setPendingAlertsCount] = useState(0);
  const [subscriptions, setSubscriptions] = useState<AdminSubscriptionRow[]>([]);
  const [telemetry, setTelemetry] = useState<MaintenanceTelemetry | null>(null);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshSignal, setRefreshSignal] = useState(0);
  const [dispatchingAlerts, setDispatchingAlerts] = useState(false);

  // Sync initial section from URL `?tab=...`
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const tab = params.get('tab') as AdminSectionId | null;
    if (tab && VALID_SECTIONS.includes(tab)) {
      setActiveSection(tab);
    }
  }, []);

  const handleSelectSection = (section: AdminSectionId) => {
    setActiveSection(section);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (section === 'overview') url.searchParams.delete('tab');
      else url.searchParams.set('tab', section);
      window.history.replaceState({}, '', url.toString());
    }
  };

  const fetchAllAdminData = useCallback(async (silent = false, bumpChildren = false) => {
    if (!silent) setLoading(true);
    else setRefreshing(true);

    try {
      const [usersRes, statsRes, subsRes, maintRes] = await Promise.all([
        fetch('/api/admin/users', { cache: 'no-store' }),
        fetch('/api/admin/stats', { cache: 'no-store' }),
        fetch('/api/admin/subscriptions', { cache: 'no-store' }),
        fetch('/api/admin/maintenance', { cache: 'no-store' }),
      ]);

      const [usersData, statsData, subsData, maintData] = await Promise.all([
        usersRes.json(),
        statsRes.json(),
        subsRes.json(),
        maintRes.json(),
      ]);

      if (!usersRes.ok) throw new Error(usersData.error || 'Failed to fetch users');
      if (!statsRes.ok) throw new Error(statsData.error || 'Failed to fetch stats');

      setUsers(usersData.users ?? []);
      setStats(statsData.stats ?? null);
      setPendingAlertsCount(Number(statsData.systemHealth?.pendingAlerts ?? 0));
      if (subsRes.ok) setSubscriptions(subsData.subscriptions ?? []);
      if (maintRes.ok) setTelemetry(maintData);

      if (bumpChildren) setRefreshSignal((n) => n + 1);
      if (silent) toast.success('Admin console refreshed');
    } catch (err: unknown) {
      console.error(err);
      toast.error(err instanceof Error ? err.message : 'Error loading admin console');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchAllAdminData();
  }, [fetchAllAdminData]);

  const handleManualDispatch = async () => {
    setDispatchingAlerts(true);
    try {
      const res = await fetch('/api/admin/maintenance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'dispatch_approved_alerts' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Dispatch failed');
      toast.success(data.message);
      fetchAllAdminData(false, true);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Manual dispatch failed');
    } finally {
      setDispatchingAlerts(false);
    }
  };

  const counts = useMemo(() => {
    let admin = 0;
    let analyst = 0;
    let publicUser = 0;
    let pendingAnalysts = 0;
    for (const u of users) {
      if (u.role === 'admin') admin++;
      else if (u.role === 'analyst') {
        analyst++;
        if (u.approvalStatus === 'pending') pendingAnalysts++;
      } else {
        publicUser++;
      }
    }
    const pendingSubscribers = subscriptions.filter((s) => !s.isActive).length;
    const activeSessions = (telemetry?.sessions ?? []).filter((s) => !s.isChallenge).length;

    return {
      admin,
      analyst,
      publicUser,
      pendingAnalysts,
      pendingSubscribers,
      activeSessions,
      failedDeliveries: telemetry?.deliveryTotals?.failed ?? 0,
    };
  }, [users, subscriptions, telemetry]);

  const sectionMeta = ADMIN_SECTION_TITLES[activeSection];

  return (
    <div className="flex-1 flex flex-col md:flex-row min-h-[calc(100vh-4rem)]">
      <AdminSidebar
        activeSection={activeSection}
        onSelectSection={handleSelectSection}
        badges={{
          pendingAnalysts: counts.pendingAnalysts,
          pendingSubscribers: counts.pendingSubscribers,
          pendingAlerts: pendingAlertsCount,
          failedDeliveries: counts.failedDeliveries,
        }}
      />

      <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-8 py-6 max-w-[1400px] w-full mx-auto space-y-6">
        {/* Section Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b pb-4">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold tracking-tight">{sectionMeta.title}</h1>
            <p className="text-muted-foreground text-xs sm:text-sm mt-0.5">{sectionMeta.subtitle}</p>
          </div>
          <Button
            onClick={() => fetchAllAdminData(true, true)}
            variant="outline"
            size="sm"
            disabled={refreshing || loading}
            className="w-full sm:w-auto shrink-0"
          >
            <RefreshCw className={`h-4 w-4 mr-2 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh All
          </Button>
        </div>

        {/* OVERVIEW SECTION */}
        {activeSection === 'overview' && (
          <div className="space-y-6">
            {loading ? (
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <Card key={i} className="animate-pulse">
                    <CardHeader className="h-10 bg-muted/50 pb-2" />
                    <CardContent className="h-16 bg-muted/30 pt-0" />
                  </Card>
                ))}
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <Card
                  className="shadow-sm hover:border-primary/40 transition-colors cursor-pointer"
                  onClick={() => handleSelectSection('users')}
                >
                  <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                    <CardTitle className="text-sm font-medium">Registered Accounts</CardTitle>
                    <Users className="h-4 w-4 text-muted-foreground" />
                  </CardHeader>
                  <CardContent>
                    <div className="flex items-baseline gap-2">
                      <span className="text-2xl font-bold">{users.length}</span>
                      {counts.pendingAnalysts > 0 && (
                        <Badge className="bg-amber-500 text-black text-[10px]">
                          {counts.pendingAnalysts} pending
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">
                      {counts.analyst} Analysts · {counts.publicUser} Public · {counts.admin} Admin
                    </p>
                  </CardContent>
                </Card>

                <Card
                  className="shadow-sm hover:border-primary/40 transition-colors cursor-pointer"
                  onClick={() => handleSelectSection('subscribers')}
                >
                  <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                    <CardTitle className="text-sm font-medium">Alert Subscribers</CardTitle>
                    <BellRing className="h-4 w-4 text-muted-foreground" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{stats?.total ?? subscriptions.length}</div>
                    <p className="text-xs text-muted-foreground mt-1">
                      {stats?.active ?? 0} verified active · {stats?.inactive ?? 0} pending
                    </p>
                  </CardContent>
                </Card>

                <Card
                  className="shadow-sm hover:border-primary/40 transition-colors cursor-pointer"
                  onClick={() => handleSelectSection('security')}
                >
                  <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                    <CardTitle className="text-sm font-medium">Active Sessions</CardTitle>
                    <Activity className="h-4 w-4 text-muted-foreground" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{counts.activeSessions}</div>
                    <p className="text-xs text-muted-foreground mt-1">
                      {telemetry?.rateLimits.active ?? 0} rate-limit buckets · DB{' '}
                      {telemetry?.services.database.latencyMs ?? 0} ms
                    </p>
                  </CardContent>
                </Card>

                <Card
                  className="shadow-sm hover:border-primary/40 transition-colors cursor-pointer"
                  onClick={() => handleSelectSection('data')}
                >
                  <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                    <CardTitle className="text-sm font-medium">Persisted Analyses</CardTitle>
                    <Database className="h-4 w-4 text-muted-foreground" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">
                      {telemetry?.tableCounts?.environmental_analyses ?? 0}
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">
                      {telemetry?.tableCounts?.risk_alerts ?? 0} alerts ·{' '}
                      {telemetry?.tableCounts?.audit_logs ?? 0} audit events
                    </p>
                  </CardContent>
                </Card>
              </div>
            )}

            {/* Quick Service Health Strip */}
            <Card className="shadow-sm">
              <CardHeader className="pb-3 flex flex-row items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base flex items-center gap-2">
                    <Shield className="h-4 w-4 text-emerald-500" />
                    Core Platform Health
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Live status across database, mail delivery, AI assistant, and satellite providers.
                  </CardDescription>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-xs"
                  onClick={() => handleSelectSection('security')}
                >
                  Full Diagnostics
                  <ArrowRight className="h-3.5 w-3.5 ml-1" />
                </Button>
              </CardHeader>
              <CardContent>
                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <div className="rounded-lg border bg-muted/30 p-3 flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 font-medium">
                      <Database className="h-4 w-4 text-emerald-500" />
                      PostgreSQL
                    </span>
                    <Badge variant="outline" className="text-emerald-500 border-emerald-500/40 bg-emerald-500/10">
                      {telemetry?.services.database.connected
                        ? `${telemetry.services.database.latencyMs} ms`
                        : 'Checking'}
                    </Badge>
                  </div>
                  <div className="rounded-lg border bg-muted/30 p-3 flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 font-medium">
                      <Mail className="h-4 w-4 text-indigo-500" />
                      Email / SMTP
                    </span>
                    <Badge
                      variant="outline"
                      className={
                        telemetry?.services.email.configured
                          ? 'text-emerald-500 border-emerald-500/40 bg-emerald-500/10'
                          : 'text-amber-500 border-amber-500/40 bg-amber-500/10'
                      }
                    >
                      {telemetry?.services.email.configured ? 'Configured' : 'Not Configured'}
                    </Badge>
                  </div>
                  <div className="rounded-lg border bg-muted/30 p-3 flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 font-medium">
                      <Bot className="h-4 w-4 text-sky-500" />
                      Claude AI
                    </span>
                    <Badge
                      variant="outline"
                      className={
                        telemetry?.services.anthropicAi.configured
                          ? 'text-emerald-500 border-emerald-500/40 bg-emerald-500/10'
                          : 'text-amber-500 border-amber-500/40 bg-amber-500/10'
                      }
                    >
                      {telemetry?.services.anthropicAi.configured ? 'Configured' : 'Not Configured'}
                    </Badge>
                  </div>
                  <div className="rounded-lg border bg-muted/30 p-3 flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 font-medium">
                      <Satellite className="h-4 w-4 text-violet-500" />
                      Sentinel Hub
                    </span>
                    <Badge
                      variant="outline"
                      className={
                        telemetry?.services.sentinelHub.configured
                          ? 'text-emerald-500 border-emerald-500/40 bg-emerald-500/10'
                          : 'text-amber-500 border-amber-500/40 bg-amber-500/10'
                      }
                    >
                      {telemetry?.services.sentinelHub.configured ? 'Configured' : 'Not Configured'}
                    </Badge>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Quick Action Cards */}
            <div className="grid md:grid-cols-3 gap-4">
              <Card className="shadow-sm">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <Users className="h-4 w-4 text-indigo-500" />
                    User &amp; Role Management
                  </CardTitle>
                  <CardDescription className="text-xs">
                    {counts.pendingAnalysts > 0
                      ? `${counts.pendingAnalysts} analyst registration(s) awaiting review.`
                      : 'All analyst registrations are currently up to date.'}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <Button
                    size="sm"
                    variant="outline"
                    className="w-full justify-between text-xs"
                    onClick={() => handleSelectSection('users')}
                  >
                    Open Users &amp; Access
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </CardContent>
              </Card>

              <Card className="shadow-sm">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <BellRing className="h-4 w-4 text-amber-500" />
                    Subscriber Outreach
                  </CardTitle>
                  <CardDescription className="text-xs">
                    {counts.pendingSubscribers > 0
                      ? `${counts.pendingSubscribers} subscriber(s) pending email verification.`
                      : `${stats?.active ?? 0} verified subscriber(s) ready for alerts.`}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <Button
                    size="sm"
                    variant="outline"
                    className="w-full justify-between text-xs"
                    onClick={() => handleSelectSection('subscribers')}
                  >
                    Manage Subscribers
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </CardContent>
              </Card>

              <Card className="shadow-sm">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-red-500" />
                    Alerts &amp; Audit Trail
                  </CardTitle>
                  <CardDescription className="text-xs">
                    {counts.failedDeliveries > 0
                      ? `${counts.failedDeliveries} failed delivery attempt(s) logged.`
                      : 'Review queued alerts or export audit logs to CSV.'}
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    className="flex-1 text-xs"
                    onClick={() => handleSelectSection('alerts')}
                  >
                    Alerts Queue
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="flex-1 text-xs"
                    onClick={() => handleSelectSection('audit')}
                  >
                    Audit Logs
                  </Button>
                </CardContent>
              </Card>
            </div>
          </div>
        )}

        {/* USERS & ACCESS SECTION */}
        {activeSection === 'users' && (
          <AdminUsersSection
            users={users}
            loading={loading}
            onUsersChange={setUsers}
            onDataMutated={() => fetchAllAdminData(false, true)}
          />
        )}

        {/* SUBSCRIBERS & OUTREACH SECTION */}
        {activeSection === 'subscribers' && (
          <AdminSubscribersSection
            subscriptions={subscriptions}
            loading={loading}
            deliveries={telemetry?.deliveries ?? []}
            deliveryTotals={telemetry?.deliveryTotals}
            onRefresh={() => fetchAllAdminData(false, true)}
          />
        )}

        {/* ALERTS & DISPATCH SECTION */}
        {activeSection === 'alerts' && (
          <div className="space-y-4">
            <Card className="shadow-sm">
              <CardHeader className="py-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <CardTitle className="text-sm flex items-center gap-2">
                      <Send className="h-4 w-4 text-primary" />
                      Manual Approved-Alert Dispatch
                    </CardTitle>
                    <CardDescription className="text-xs mt-0.5">
                      Run the same freshness-gated delivery pipeline as the scheduled cron job for all analyst-approved alerts.
                    </CardDescription>
                  </div>
                  <Button
                    size="sm"
                    onClick={handleManualDispatch}
                    disabled={dispatchingAlerts}
                    className="shrink-0"
                  >
                    {dispatchingAlerts ? (
                      <>
                        <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                        Dispatching…
                      </>
                    ) : (
                      <>
                        <Send className="h-4 w-4 mr-1.5" />
                        Dispatch Approved Alerts Now
                      </>
                    )}
                  </Button>
                </div>
              </CardHeader>
            </Card>
            <NationalRiskSummaryPanel
              refreshSignal={refreshSignal}
              onScanComplete={() => fetchAllAdminData(false, true)}
            />
            <AlertsManagementPanel refreshSignal={refreshSignal} />
          </div>
        )}

        {/* AI / ML MODELS & CALIBRATION SECTION */}
        {activeSection === 'models' && (
          <ModelPerformancePanel canManage={true} refreshSignal={refreshSignal} />
        )}

        {/* DATA, ANALYSES & CACHE SECTION */}
        {activeSection === 'data' && (
          <AdminDataSection
            telemetry={telemetry}
            onRefresh={() => fetchAllAdminData(false, true)}
          />
        )}

        {/* SYSTEM CONFIGURATION SECTION */}
        {activeSection === 'config' && <AdminConfigPanel refreshSignal={refreshSignal} />}

        {/* SECURITY, SESSIONS & DIAGNOSTICS SECTION */}
        {activeSection === 'security' && (
          <AdminSecuritySection
            telemetry={telemetry}
            currentAdminEmail={currentUser?.email ?? 'admin@isi.rw'}
            onRefresh={() => fetchAllAdminData(false, true)}
          />
        )}

        {/* FULL-WIDTH AUDIT LOGS SECTION */}
        {activeSection === 'audit' && <AuditLogsPanel refreshSignal={refreshSignal} />}
      </main>
    </div>
  );
}
