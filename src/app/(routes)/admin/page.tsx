'use client';

import { useEffect, useMemo, useState } from 'react';
import { Navigation } from '@/components/navigation';
import { AuthGuard } from '@/components/auth-guard';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Users,
  BellRing,
  CalendarDays,
  ShieldCheck,
  RefreshCw,
  AlertCircle,
  Search,
  Pencil,
  Trash2,
  X,
  Activity,
  Database,
  Mail,
  Satellite,
  Mountain,
  Eye,
  EyeOff,
  Loader2,
  Check,
  Ban,
} from 'lucide-react';
import { AlertsManagementPanel } from '@/components/alerts-management-panel';
import { AuditLogsPanel } from '@/components/audit-logs-panel';
import { AdminConfigPanel } from '@/components/admin-config-panel';
import toast from 'react-hot-toast';

interface UserRecord {
  id: string;
  email: string;
  name: string;
  role: 'analyst' | 'public_user' | 'admin';
  createdAt: string;
  organization?: string;
  approvalStatus?: 'pending' | 'approved' | 'rejected';
}

interface SubscriptionStats {
  total: number;
  active: number;
  inactive: number;
  byFrequency: {
    immediate: number;
    daily: number;
    weekly: number;
  };
}

interface SystemHealth {
  databaseConnected: boolean;
  emailConfigured: boolean;
  emailProviderLabel: string;
  sentinelConfigured: boolean;
  openTopographyConfigured: boolean;
  activeSessions: number;
  pendingAlerts: number;
}

interface EditUserForm {
  name: string;
  email: string;
  organization: string;
  role: 'analyst' | 'public_user' | 'admin';
  approvalStatus: 'pending' | 'approved' | 'rejected';
  password: string;
}

export default function AdminPage() {
  return (
    <div className="min-h-screen bg-background">
      <Navigation />

      <AuthGuard allowedRoles={['admin']}>
        <DashboardContent />
      </AuthGuard>
    </div>
  );
}

function DashboardContent() {
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [stats, setStats] = useState<SubscriptionStats | null>(null);
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshSignal, setRefreshSignal] = useState(0);

  // User directory filters
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | 'admin' | 'analyst' | 'public_user'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'approved' | 'pending' | 'rejected'>('all');

  // Edit user modal state
  const [editingUser, setEditingUser] = useState<UserRecord | null>(null);
  const [editForm, setEditForm] = useState<EditUserForm>({
    name: '',
    email: '',
    organization: '',
    role: 'public_user',
    approvalStatus: 'approved',
    password: '',
  });
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [savingUser, setSavingUser] = useState(false);

  // Delete confirmation modal state
  const [deletingUser, setDeletingUser] = useState<UserRecord | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  // Inline row action busy state
  const [busyUserId, setBusyUserId] = useState<string | null>(null);

  const fetchDashboardData = async (silent = false, refreshChildPanels = false) => {
    if (!silent) setLoading(true);
    else setRefreshing(true);

    try {
      const [usersRes, statsRes] = await Promise.all([
        fetch('/api/admin/users', { cache: 'no-store' }),
        fetch('/api/admin/stats', { cache: 'no-store' }),
      ]);

      const [usersData, statsData] = await Promise.all([usersRes.json(), statsRes.json()]);
      if (!usersRes.ok) throw new Error(usersData.error || 'Failed to fetch users');
      if (!statsRes.ok) throw new Error(statsData.error || 'Failed to fetch subscription stats');

      setUsers(usersData.users ?? []);
      setStats(statsData.stats ?? null);
      setHealth(statsData.systemHealth ?? null);

      if (refreshChildPanels) {
        setRefreshSignal((prev) => prev + 1);
      }
      if (silent) toast.success('Dashboard metrics refreshed');
    } catch (err: unknown) {
      console.error(err);
      toast.error(err instanceof Error ? err.message : 'Error loading dashboard metrics');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const formatDate = (isoString: string) => {
    return new Date(isoString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getRoleBadge = (role: string) => {
    switch (role) {
      case 'admin':
        return <Badge className="bg-red-600 hover:bg-red-700 text-white font-semibold">Admin</Badge>;
      case 'analyst':
        return <Badge className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold">Analyst</Badge>;
      default:
        return <Badge variant="outline" className="text-muted-foreground">Public User</Badge>;
    }
  };

  const getApprovalBadge = (status?: string) => {
    switch (status) {
      case 'pending':
        return <Badge className="bg-amber-500 text-black font-medium">Pending</Badge>;
      case 'rejected':
        return <Badge variant="destructive">Rejected</Badge>;
      case 'approved':
      default:
        return (
          <Badge variant="outline" className="text-emerald-500 border-emerald-500/40 bg-emerald-500/10">
            Approved
          </Badge>
        );
    }
  };

  const openEditModal = (user: UserRecord) => {
    setEditingUser(user);
    setEditForm({
      name: user.name,
      email: user.email,
      organization: user.organization ?? '',
      role: user.role,
      approvalStatus: user.approvalStatus ?? 'approved',
      password: '',
    });
    setShowNewPassword(false);
  };

  const handleSaveUserEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;

    if (!editForm.name.trim()) {
      toast.error('Full name is required');
      return;
    }
    if (!editForm.email.trim()) {
      toast.error('Email address is required');
      return;
    }
    if (editForm.password.length > 0 && editForm.password.length < 8) {
      toast.error('New password must be at least 8 characters');
      return;
    }

    setSavingUser(true);
    try {
      const payload: Record<string, unknown> = {
        userId: editingUser.id,
        action: 'update',
        name: editForm.name.trim(),
        email: editForm.email.trim(),
        organization: editForm.organization.trim(),
      };
      if (editingUser.role !== 'admin') {
        payload.role = editForm.role;
        payload.approvalStatus = editForm.approvalStatus;
      }
      if (editForm.password.length > 0) {
        payload.password = editForm.password;
      }

      const res = await fetch('/api/admin/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update user');

      setUsers((prev) => prev.map((u) => (u.id === editingUser.id ? data.user : u)));
      setEditingUser(null);
      setRefreshSignal((prev) => prev + 1);
      toast.success(data.message || 'User updated successfully');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to update user');
    } finally {
      setSavingUser(false);
    }
  };

  const handleApproval = async (userId: string, action: 'approve' | 'reject') => {
    setBusyUserId(userId);
    try {
      const res = await fetch('/api/admin/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, action }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Action failed');
      setUsers((prev) => prev.map((u) => (u.id === userId ? data.user : u)));
      setRefreshSignal((prev) => prev + 1);
      toast.success(data.message);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to update account');
    } finally {
      setBusyUserId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingUser) return;
    setDeletingBusy(true);
    try {
      const res = await fetch('/api/admin/users', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: deletingUser.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to delete user');

      setUsers((prev) => prev.filter((u) => u.id !== deletingUser.id));
      setDeletingUser(null);
      setRefreshSignal((prev) => prev + 1);
      toast.success(data.message || 'Account deleted');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete user');
    } finally {
      setDeletingBusy(false);
    }
  };

  const roleCounts = useMemo(() => {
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
    return { admin, analyst, publicUser, pendingAnalysts };
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      const status = u.approvalStatus ?? 'approved';
      if (statusFilter !== 'all' && status !== statusFilter) return false;
      if (q) {
        const hay = `${u.name} ${u.email} ${u.organization ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [users, searchQuery, roleFilter, statusFilter]);

  const hasActiveUserFilters =
    searchQuery.trim().length > 0 || roleFilter !== 'all' || statusFilter !== 'all';

  return (
    <>
      <div className="container mx-auto px-4 py-8 max-w-7xl space-y-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight mb-1">Admin Dashboard</h1>
            <p className="text-muted-foreground text-sm">
              Manage user accounts, RBAC permissions, alert thresholds, and system telemetry.
            </p>
          </div>

          <Button
            onClick={() => fetchDashboardData(true, true)}
            variant="outline"
            disabled={refreshing || loading}
            className="w-full sm:w-auto"
          >
            <RefreshCw className={`h-4 w-4 mr-2 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh All
          </Button>
        </div>

        {/* Top KPI Cards */}
        {loading ? (
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {[1, 2, 3, 4].map((i) => (
              <Card key={i} className="animate-pulse">
                <CardHeader className="h-10 bg-muted/50 pb-2" />
                <CardContent className="h-20 bg-muted/30 pt-0" />
              </Card>
            ))}
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            <Card className="shadow-sm">
              <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                <CardTitle className="text-sm font-medium">Registered Accounts</CardTitle>
                <Users className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl font-bold">{users.length}</span>
                  {roleCounts.pendingAnalysts > 0 && (
                    <Badge className="bg-amber-500 text-black text-[10px]">
                      {roleCounts.pendingAnalysts} pending
                    </Badge>
                  )}
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  {roleCounts.analyst} Analysts · {roleCounts.publicUser} Public · {roleCounts.admin} Admin
                </p>
              </CardContent>
            </Card>

            <Card className="shadow-sm">
              <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                <CardTitle className="text-sm font-medium">Alert Subscribers</CardTitle>
                <BellRing className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{stats?.total ?? 0}</div>
                <p className="text-xs text-muted-foreground mt-1">
                  {stats?.active ?? 0} verified active · {stats?.inactive ?? 0} pending verification
                </p>
              </CardContent>
            </Card>

            <Card className="shadow-sm">
              <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                <CardTitle className="text-sm font-medium">Active Sessions &amp; Queue</CardTitle>
                <Activity className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{health?.activeSessions ?? 0}</div>
                <p className="text-xs text-muted-foreground mt-1">
                  Active sessions · {health?.pendingAlerts ?? 0} alerts pending analyst review
                </p>
              </CardContent>
            </Card>

            <Card className="shadow-sm">
              <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                <CardTitle className="text-sm font-medium">Notification Cadence</CardTitle>
                <CalendarDays className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {(stats?.byFrequency.immediate ?? 0) +
                    (stats?.byFrequency.daily ?? 0) +
                    (stats?.byFrequency.weekly ?? 0)}
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  {stats?.byFrequency.immediate ?? 0} immediate · {stats?.byFrequency.daily ?? 0} daily ·{' '}
                  {stats?.byFrequency.weekly ?? 0} weekly
                </p>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Full-Width User Accounts Directory */}
        <Card className="shadow-sm">
          <CardHeader className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-indigo-500" />
                  User Accounts Directory
                </CardTitle>
                <CardDescription className="mt-1">
                  Search, filter, approve analysts, edit full account details, or remove non-admin accounts.
                </CardDescription>
              </div>
              {roleCounts.pendingAnalysts > 0 && (
                <Button
                  type="button"
                  size="sm"
                  className="bg-amber-500 hover:bg-amber-600 text-black w-fit"
                  onClick={() => {
                    setRoleFilter('analyst');
                    setStatusFilter('pending');
                  }}
                >
                  {roleCounts.pendingAnalysts} analyst{roleCounts.pendingAnalysts > 1 ? 's' : ''} awaiting approval
                </Button>
              )}
            </div>

            {/* Search & Filters */}
            <div className="flex flex-col md:flex-row md:items-center gap-2.5 pt-1">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search by name, email, or organization..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9 h-9 text-sm"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filter by role"
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value as typeof roleFilter)}
                  className="h-9 rounded-md border border-input bg-background px-3 text-xs font-medium"
                >
                  <option value="all">All Roles</option>
                  <option value="admin">Admin ({roleCounts.admin})</option>
                  <option value="analyst">Analyst ({roleCounts.analyst})</option>
                  <option value="public_user">Public User ({roleCounts.publicUser})</option>
                </select>

                <select
                  aria-label="Filter by approval status"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
                  className="h-9 rounded-md border border-input bg-background px-3 text-xs font-medium"
                >
                  <option value="all">All Statuses</option>
                  <option value="approved">Approved</option>
                  <option value="pending">Pending</option>
                  <option value="rejected">Rejected</option>
                </select>

                {hasActiveUserFilters && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-9 text-xs text-muted-foreground"
                    onClick={() => {
                      setSearchQuery('');
                      setRoleFilter('all');
                      setStatusFilter('all');
                    }}
                  >
                    <X className="h-3.5 w-3.5 mr-1" />
                    Reset
                  </Button>
                )}

                <Badge variant="secondary" className="text-xs font-normal h-7 px-2.5">
                  {filteredUsers.length} of {users.length}
                </Badge>
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            {loading ? (
              <div className="p-6 space-y-3">
                <div className="h-8 bg-muted rounded w-full animate-pulse" />
                <div className="h-8 bg-muted rounded w-full animate-pulse" />
                <div className="h-8 bg-muted rounded w-full animate-pulse" />
              </div>
            ) : users.length === 0 ? (
              <div className="flex flex-col items-center justify-center p-10 text-center text-muted-foreground space-y-2 border-t">
                <AlertCircle className="h-8 w-8 text-muted-foreground" />
                <p className="text-sm font-medium">No registered accounts yet</p>
                <p className="text-xs">User registration details will populate here once accounts are created.</p>
              </div>
            ) : filteredUsers.length === 0 ? (
              <div className="flex flex-col items-center justify-center p-10 text-center text-muted-foreground space-y-2 border-t">
                <Search className="h-7 w-7 text-muted-foreground/70" />
                <p className="text-sm font-medium">No accounts match your current filters</p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setSearchQuery('');
                    setRoleFilter('all');
                    setStatusFilter('all');
                  }}
                >
                  Clear Filters
                </Button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left border-t">
                  <thead className="bg-muted/30 text-muted-foreground uppercase text-xs">
                    <tr>
                      <th className="px-4 py-3 font-semibold whitespace-nowrap">User Name</th>
                      <th className="px-4 py-3 font-semibold whitespace-nowrap">Email</th>
                      <th className="px-4 py-3 font-semibold whitespace-nowrap">Role</th>
                      <th className="px-4 py-3 font-semibold whitespace-nowrap">Organization</th>
                      <th className="px-4 py-3 font-semibold whitespace-nowrap">Status</th>
                      <th className="px-4 py-3 font-semibold whitespace-nowrap">Registered At</th>
                      <th className="px-4 py-3 font-semibold text-right whitespace-nowrap">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {filteredUsers.map((user) => (
                      <tr key={user.id} className="hover:bg-muted/40 transition-colors">
                        <td className="px-4 py-3 font-medium whitespace-nowrap">{user.name}</td>
                        <td className="px-4 py-3 text-muted-foreground">{user.email}</td>
                        <td className="px-4 py-3 whitespace-nowrap">{getRoleBadge(user.role)}</td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">
                          {user.organization || '—'}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {getApprovalBadge(user.approvalStatus)}
                        </td>
                        <td className="px-4 py-3 text-xs text-muted-foreground whitespace-nowrap">
                          {formatDate(user.createdAt)}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            {user.role === 'analyst' && user.approvalStatus === 'pending' && (
                              <>
                                <Button
                                  size="sm"
                                  variant="default"
                                  className="h-7 px-2.5 text-xs"
                                  disabled={busyUserId === user.id}
                                  onClick={() => handleApproval(user.id, 'approve')}
                                  title="Approve analyst"
                                >
                                  <Check className="h-3.5 w-3.5 mr-1" />
                                  Approve
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-7 px-2.5 text-xs text-destructive hover:text-destructive"
                                  disabled={busyUserId === user.id}
                                  onClick={() => handleApproval(user.id, 'reject')}
                                  title="Reject analyst"
                                >
                                  <Ban className="h-3.5 w-3.5 mr-1" />
                                  Reject
                                </Button>
                              </>
                            )}
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 px-2.5 text-xs"
                              onClick={() => openEditModal(user)}
                              title={`Edit ${user.name}`}
                            >
                              <Pencil className="h-3.5 w-3.5 mr-1" />
                              Edit
                            </Button>
                            {user.role !== 'admin' && (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive"
                                onClick={() => setDeletingUser(user)}
                                title={`Delete ${user.name}`}
                                aria-label={`Delete ${user.name}`}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Live System Health & Provider Status Strip */}
        <Card className="shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Activity className="h-5 w-5 text-emerald-500" />
              System Health &amp; Service Integrations
            </CardTitle>
            <CardDescription className="text-xs">
              Live server-checked connectivity and external provider configuration status.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="rounded-lg border bg-muted/30 p-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Database className="h-4 w-4 text-emerald-500 shrink-0" />
                  <div className="truncate">
                    <p className="font-medium text-foreground">PostgreSQL</p>
                    <p className="text-[11px] text-muted-foreground">9 relational tables</p>
                  </div>
                </div>
                <Badge
                  variant="outline"
                  className="text-emerald-500 border-emerald-500/40 bg-emerald-500/10 shrink-0"
                >
                  {health?.databaseConnected ? 'Connected' : 'Checking'}
                </Badge>
              </div>

              <div className="rounded-lg border bg-muted/30 p-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Mail className="h-4 w-4 text-indigo-500 shrink-0" />
                  <div className="truncate">
                    <p className="font-medium text-foreground">
                      {health?.emailProviderLabel ?? 'Email Delivery'}
                    </p>
                    <p className="text-[11px] text-muted-foreground">OTP &amp; alert dispatch</p>
                  </div>
                </div>
                {health?.emailConfigured ? (
                  <Badge
                    variant="outline"
                    className="text-emerald-500 border-emerald-500/40 bg-emerald-500/10 shrink-0"
                  >
                    Configured
                  </Badge>
                ) : (
                  <Badge
                    variant="outline"
                    className="text-amber-500 border-amber-500/40 bg-amber-500/10 shrink-0"
                  >
                    Not Configured
                  </Badge>
                )}
              </div>

              <div className="rounded-lg border bg-muted/30 p-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Satellite className="h-4 w-4 text-sky-500 shrink-0" />
                  <div className="truncate">
                    <p className="font-medium text-foreground">Sentinel Hub</p>
                    <p className="text-[11px] text-muted-foreground">Optical NDVI/NDWI/NDMI</p>
                  </div>
                </div>
                {health?.sentinelConfigured ? (
                  <Badge
                    variant="outline"
                    className="text-emerald-500 border-emerald-500/40 bg-emerald-500/10 shrink-0"
                  >
                    Configured
                  </Badge>
                ) : (
                  <Badge
                    variant="outline"
                    className="text-amber-500 border-amber-500/40 bg-amber-500/10 shrink-0"
                  >
                    Not Configured
                  </Badge>
                )}
              </div>

              <div className="rounded-lg border bg-muted/30 p-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Mountain className="h-4 w-4 text-violet-500 shrink-0" />
                  <div className="truncate">
                    <p className="font-medium text-foreground">OpenTopography</p>
                    <p className="text-[11px] text-muted-foreground">Terrain DEM proxy</p>
                  </div>
                </div>
                {health?.openTopographyConfigured ? (
                  <Badge
                    variant="outline"
                    className="text-emerald-500 border-emerald-500/40 bg-emerald-500/10 shrink-0"
                  >
                    Configured
                  </Badge>
                ) : (
                  <Badge
                    variant="outline"
                    className="text-amber-500 border-amber-500/40 bg-amber-500/10 shrink-0"
                  >
                    Not Configured
                  </Badge>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* System Configuration & Authorized Data Sources */}
        <AdminConfigPanel refreshSignal={refreshSignal} />

        {/* Early Warning Alerts & Audit Logs */}
        <div className="grid lg:grid-cols-2 gap-8">
          <AlertsManagementPanel refreshSignal={refreshSignal} />
          <AuditLogsPanel refreshSignal={refreshSignal} />
        </div>
      </div>

      {/* Edit User Details Dialog */}
      <Dialog
        open={Boolean(editingUser)}
        onOpenChange={(open) => {
          if (!open && !savingUser) setEditingUser(null);
        }}
      >
        <DialogContent className="sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Pencil className="h-4 w-4 text-primary" />
              Edit User Account
            </DialogTitle>
            <DialogDescription>
              Update profile details, permissions, approval status, or reset password for{' '}
              <span className="font-medium text-foreground">{editingUser?.email}</span>.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveUserEdit} className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="edit-user-name">Full Name</Label>
                <Input
                  id="edit-user-name"
                  value={editForm.name}
                  onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))}
                  disabled={savingUser}
                  required
                  maxLength={255}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="edit-user-org">Organization</Label>
                <Input
                  id="edit-user-org"
                  placeholder="e.g. REMA, University, NGO"
                  value={editForm.organization}
                  onChange={(e) => setEditForm((f) => ({ ...f, organization: e.target.value }))}
                  disabled={savingUser}
                  maxLength={255}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="edit-user-email">Email Address</Label>
              <Input
                id="edit-user-email"
                type="email"
                value={editForm.email}
                onChange={(e) => setEditForm((f) => ({ ...f, email: e.target.value }))}
                disabled={savingUser}
                required
                maxLength={255}
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="edit-user-role">Role</Label>
                {editingUser?.role === 'admin' ? (
                  <Input id="edit-user-role" value="Administrator (Protected)" disabled />
                ) : (
                  <select
                    id="edit-user-role"
                    value={editForm.role}
                    onChange={(e) =>
                      setEditForm((f) => ({
                        ...f,
                        role: e.target.value as 'public_user' | 'analyst',
                      }))
                    }
                    disabled={savingUser}
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  >
                    <option value="public_user">Public User</option>
                    <option value="analyst">Analyst</option>
                  </select>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="edit-user-status">Approval Status</Label>
                {editingUser?.role === 'admin' ? (
                  <Input id="edit-user-status" value="Approved (Protected)" disabled />
                ) : (
                  <select
                    id="edit-user-status"
                    value={editForm.approvalStatus}
                    onChange={(e) =>
                      setEditForm((f) => ({
                        ...f,
                        approvalStatus: e.target.value as 'pending' | 'approved' | 'rejected',
                      }))
                    }
                    disabled={savingUser}
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  >
                    <option value="approved">Approved</option>
                    <option value="pending">Pending</option>
                    <option value="rejected">Rejected</option>
                  </select>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="edit-user-password">Reset Password (optional)</Label>
              <div className="relative">
                <Input
                  id="edit-user-password"
                  type={showNewPassword ? 'text' : 'password'}
                  placeholder="Leave blank to keep current password (min 8 chars)"
                  value={editForm.password}
                  onChange={(e) => setEditForm((f) => ({ ...f, password: e.target.value }))}
                  disabled={savingUser}
                  minLength={8}
                  className="pr-10"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="absolute right-1 top-1 h-8 w-8 p-0 text-muted-foreground"
                  onClick={() => setShowNewPassword((v) => !v)}
                  aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                >
                  {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </Button>
              </div>
            </div>

            <p className="text-xs text-muted-foreground rounded-md bg-muted/40 border p-2.5">
              {editingUser?.role === 'admin'
                ? 'Administrator role and approval status are protected by server-side RBAC policy. Profile and password updates are audited.'
                : 'Changing email, role, approval status, or password immediately revokes this user\u2019s active sessions and logs an audit entry.'}
            </p>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditingUser(null)}
                disabled={savingUser}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={savingUser}>
                {savingUser ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Saving...
                  </>
                ) : (
                  'Save Changes'
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete User Confirmation Dialog */}
      <Dialog
        open={Boolean(deletingUser)}
        onOpenChange={(open) => {
          if (!open && !deletingBusy) setDeletingUser(null);
        }}
      >
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle className="text-destructive">Delete User Account</DialogTitle>
            <DialogDescription>
              Permanently delete <strong className="text-foreground">{deletingUser?.name}</strong> (
              {deletingUser?.email})? Their active sessions will be revoked immediately and this
              action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeletingUser(null)}
              disabled={deletingBusy}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleConfirmDelete}
              disabled={deletingBusy}
            >
              {deletingBusy ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Deleting...
                </>
              ) : (
                'Delete Account'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
