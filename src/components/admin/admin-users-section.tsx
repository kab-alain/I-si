'use client';

import { useMemo, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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
  ShieldCheck,
  Search,
  Pencil,
  Trash2,
  X,
  UserPlus,
  Eye,
  EyeOff,
  Loader2,
  Check,
  Ban,
  LogOut,
  AlertCircle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import type { UserRecord } from './types';

interface AdminUsersSectionProps {
  users: UserRecord[];
  loading: boolean;
  onUsersChange: (updater: (prev: UserRecord[]) => UserRecord[]) => void;
  onDataMutated: () => void;
}

interface EditUserForm {
  name: string;
  email: string;
  organization: string;
  role: 'analyst' | 'public_user' | 'admin';
  approvalStatus: 'pending' | 'approved' | 'rejected';
  password: string;
}

interface CreateUserForm {
  name: string;
  email: string;
  organization: string;
  role: 'analyst' | 'public_user';
  approvalStatus: 'approved' | 'pending';
  password: string;
}

export function AdminUsersSection({
  users,
  loading,
  onUsersChange,
  onDataMutated,
}: AdminUsersSectionProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | 'admin' | 'analyst' | 'public_user'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'approved' | 'pending' | 'rejected'>('all');

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState<CreateUserForm>({
    name: '',
    email: '',
    organization: '',
    role: 'analyst',
    approvalStatus: 'approved',
    password: '',
  });
  const [showCreatePw, setShowCreatePw] = useState(false);
  const [creating, setCreating] = useState(false);

  // Edit modal
  const [editingUser, setEditingUser] = useState<UserRecord | null>(null);
  const [editForm, setEditForm] = useState<EditUserForm>({
    name: '',
    email: '',
    organization: '',
    role: 'public_user',
    approvalStatus: 'approved',
    password: '',
  });
  const [showEditPw, setShowEditPw] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);

  // Delete modal
  const [deletingUser, setDeletingUser] = useState<UserRecord | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  // Inline action busy state
  const [busyUserId, setBusyUserId] = useState<string | null>(null);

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

  const hasFilters =
    searchQuery.trim().length > 0 || roleFilter !== 'all' || statusFilter !== 'all';

  const formatDate = (iso: string) =>
    new Date(iso).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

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
    setShowEditPw(false);
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createForm.name.trim() || !createForm.email.trim()) {
      toast.error('Name and email are required');
      return;
    }
    if (createForm.password.length < 8) {
      toast.error('Password must be at least 8 characters');
      return;
    }

    setCreating(true);
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: createForm.name.trim(),
          email: createForm.email.trim(),
          organization: createForm.organization.trim(),
          role: createForm.role,
          approvalStatus: createForm.approvalStatus,
          password: createForm.password,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to create user');

      onUsersChange((prev) => [data.user, ...prev]);
      setCreateOpen(false);
      setCreateForm({
        name: '',
        email: '',
        organization: '',
        role: 'analyst',
        approvalStatus: 'approved',
        password: '',
      });
      onDataMutated();
      toast.success(data.message || 'Account created');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to create user');
    } finally {
      setCreating(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    if (!editForm.name.trim() || !editForm.email.trim()) {
      toast.error('Full name and email are required');
      return;
    }
    if (editForm.password.length > 0 && editForm.password.length < 8) {
      toast.error('New password must be at least 8 characters');
      return;
    }

    setSavingEdit(true);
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

      onUsersChange((prev) => prev.map((u) => (u.id === editingUser.id ? data.user : u)));
      setEditingUser(null);
      onDataMutated();
      toast.success(data.message || 'User updated');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to update user');
    } finally {
      setSavingEdit(false);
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
      onUsersChange((prev) => prev.map((u) => (u.id === userId ? data.user : u)));
      onDataMutated();
      toast.success(data.message);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to update account');
    } finally {
      setBusyUserId(null);
    }
  };

  const handleRevokeSessions = async (user: UserRecord) => {
    setBusyUserId(user.id);
    try {
      const res = await fetch('/api/admin/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.id, action: 'revoke_sessions' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to revoke sessions');
      onDataMutated();
      toast.success(data.message);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to revoke sessions');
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

      onUsersChange((prev) => prev.filter((u) => u.id !== deletingUser.id));
      setDeletingUser(null);
      onDataMutated();
      toast.success(data.message || 'Account deleted');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete user');
    } finally {
      setDeletingBusy(false);
    }
  };

  return (
    <>
      <Card className="shadow-sm">
        <CardHeader className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldCheck className="h-5 w-5 text-indigo-500" />
                User Accounts Directory
              </CardTitle>
              <CardDescription className="text-xs mt-1">
                Pre-create approved accounts, edit every detail, revoke sessions, or delete non-admin users.
              </CardDescription>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              {roleCounts.pendingAnalysts > 0 && (
                <Button
                  type="button"
                  size="sm"
                  className="bg-amber-500 hover:bg-amber-600 text-black h-8 text-xs"
                  onClick={() => {
                    setRoleFilter('analyst');
                    setStatusFilter('pending');
                  }}
                >
                  {roleCounts.pendingAnalysts} pending approval
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                className="h-8 text-xs"
                onClick={() => setCreateOpen(true)}
              >
                <UserPlus className="h-3.5 w-3.5 mr-1.5" />
                Create User
              </Button>
            </div>
          </div>

          <div className="flex flex-col md:flex-row md:items-center gap-2.5">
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
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
                className="h-9 rounded-md border border-input bg-background px-3 text-xs font-medium"
              >
                <option value="all">All Statuses</option>
                <option value="approved">Approved</option>
                <option value="pending">Pending</option>
                <option value="rejected">Rejected</option>
              </select>

              {hasFilters && (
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
            </div>
          ) : filteredUsers.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-10 text-center text-muted-foreground space-y-2 border-t">
              <Search className="h-7 w-7 text-muted-foreground/70" />
              <p className="text-sm font-medium">No accounts match your filters</p>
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
                                className="h-7 px-2 text-xs"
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
                                className="h-7 px-2 text-xs text-destructive hover:text-destructive"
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
                            <>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 w-7 p-0 text-muted-foreground hover:text-amber-500"
                                disabled={busyUserId === user.id}
                                onClick={() => handleRevokeSessions(user)}
                                title={`Revoke active sessions for ${user.name}`}
                                aria-label={`Revoke sessions for ${user.name}`}
                              >
                                <LogOut className="h-3.5 w-3.5" />
                              </Button>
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
                            </>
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

      {/* Create User Modal */}
      <Dialog
        open={createOpen}
        onOpenChange={(open) => {
          if (!open && !creating) setCreateOpen(false);
        }}
      >
        <DialogContent className="sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <UserPlus className="h-4 w-4 text-primary" />
              Create User Account
            </DialogTitle>
            <DialogDescription>
              Pre-provision a Public User or Analyst account directly with an initial password.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateUser} className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="create-user-name">Full Name</Label>
                <Input
                  id="create-user-name"
                  placeholder="Jane Doe"
                  value={createForm.name}
                  onChange={(e) => setCreateForm((f) => ({ ...f, name: e.target.value }))}
                  disabled={creating}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="create-user-org">Organization</Label>
                <Input
                  id="create-user-org"
                  placeholder="REMA, Meteo Rwanda, etc."
                  value={createForm.organization}
                  onChange={(e) => setCreateForm((f) => ({ ...f, organization: e.target.value }))}
                  disabled={creating}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="create-user-email">Email Address</Label>
              <Input
                id="create-user-email"
                type="email"
                placeholder="analyst@organization.rw"
                value={createForm.email}
                onChange={(e) => setCreateForm((f) => ({ ...f, email: e.target.value }))}
                disabled={creating}
                required
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="create-user-role">Role</Label>
                <select
                  id="create-user-role"
                  value={createForm.role}
                  onChange={(e) =>
                    setCreateForm((f) => ({
                      ...f,
                      role: e.target.value as 'public_user' | 'analyst',
                    }))
                  }
                  disabled={creating}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                >
                  <option value="analyst">Analyst</option>
                  <option value="public_user">Public User</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="create-user-status">Initial Status</Label>
                <select
                  id="create-user-status"
                  value={createForm.approvalStatus}
                  onChange={(e) =>
                    setCreateForm((f) => ({
                      ...f,
                      approvalStatus: e.target.value as 'approved' | 'pending',
                    }))
                  }
                  disabled={creating}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                >
                  <option value="approved">Approved (Immediate Access)</option>
                  <option value="pending">Pending Approval</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="create-user-pw">Initial Password</Label>
              <div className="relative">
                <Input
                  id="create-user-pw"
                  type={showCreatePw ? 'text' : 'password'}
                  placeholder="At least 8 characters"
                  value={createForm.password}
                  onChange={(e) => setCreateForm((f) => ({ ...f, password: e.target.value }))}
                  disabled={creating}
                  minLength={8}
                  required
                  className="pr-10"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="absolute right-1 top-1 h-8 w-8 p-0 text-muted-foreground"
                  onClick={() => setShowCreatePw((v) => !v)}
                >
                  {showCreatePw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </Button>
              </div>
            </div>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateOpen(false)}
                disabled={creating}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={creating}>
                {creating ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Creating...
                  </>
                ) : (
                  'Create Account'
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit User Modal */}
      <Dialog
        open={Boolean(editingUser)}
        onOpenChange={(open) => {
          if (!open && !savingEdit) setEditingUser(null);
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

          <form onSubmit={handleSaveEdit} className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="edit-user-name">Full Name</Label>
                <Input
                  id="edit-user-name"
                  value={editForm.name}
                  onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))}
                  disabled={savingEdit}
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
                  disabled={savingEdit}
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
                disabled={savingEdit}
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
                    disabled={savingEdit}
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
                    disabled={savingEdit}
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
                  type={showEditPw ? 'text' : 'password'}
                  placeholder="Leave blank to keep current password (min 8 chars)"
                  value={editForm.password}
                  onChange={(e) => setEditForm((f) => ({ ...f, password: e.target.value }))}
                  disabled={savingEdit}
                  minLength={8}
                  className="pr-10"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="absolute right-1 top-1 h-8 w-8 p-0 text-muted-foreground"
                  onClick={() => setShowEditPw((v) => !v)}
                >
                  {showEditPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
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
                disabled={savingEdit}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={savingEdit}>
                {savingEdit ? (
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

      {/* Delete User Confirmation Modal */}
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
              {deletingUser?.email})? Active sessions will be revoked immediately and this cannot be undone.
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
