/**
 * Role-Based Access Control (RBAC) Policy for ISI App (FR01, FR02, FR03, FR08).
 *
 * Three distinct roles enforced on the server (via `authorize`) and mirrored in UI:
 *  - Public (`public_user`): Access approved environmental information, current and
 *    predicted risk maps, awareness resources, and permitted/published notifications.
 *  - Analyst (`analyst`, requires Admin approval): Access environmental data, run
 *    assessment & prediction analyses, review analytical outputs, review/approve/publish
 *    indicative environmental risk notifications, and prepare reports.
 *  - Admin (`admin`): Manage user accounts, permissions, system configuration,
 *    authorized data-source settings, audit logs, and alert administration.
 */

import type { UserRole } from '@/lib/types/user';

export const VALID_ROLES: readonly UserRole[] = ['public_user', 'analyst', 'admin'] as const;
export const SELF_SIGNUP_ROLES: readonly UserRole[] = ['public_user', 'analyst'] as const;
export const ADMIN_ASSIGNABLE_ROLES: readonly UserRole[] = ['public_user', 'analyst'] as const;

export function isStrictAdmin(role: UserRole | string | undefined | null): boolean {
  return role === 'admin';
}

export function isAnalystRole(role: UserRole | string | undefined | null): boolean {
  return role === 'analyst';
}

export function isPublicRole(role: UserRole | string | undefined | null): boolean {
  return role === 'public_user';
}

export function isAnalystOrAdmin(role: UserRole | string | undefined | null): boolean {
  return role === 'analyst' || role === 'admin';
}

/**
 * Legacy alias retained for UI compatibility (Insights dashboard access).
 * Use `isStrictAdmin` for administrator-only server checks.
 */
export function isAdminRole(role: UserRole | string | undefined | null): boolean {
  return isAnalystOrAdmin(role);
}

/** Insights analytical dashboard & report preparation: Analyst and Admin */
export function canViewDashboard(role: UserRole | string | undefined | null): boolean {
  return isAnalystOrAdmin(role);
}

export function canPrepareReports(role: UserRole | string | undefined | null): boolean {
  return isAnalystOrAdmin(role);
}

/** Review, approve, reject, and publish indicative environmental risk notifications: Analyst and Admin */
export function canReviewAlerts(role: UserRole | string | undefined | null): boolean {
  return isAnalystOrAdmin(role);
}

/** Legacy alias for alert management UI */
export function canManageAlerts(role: UserRole | string | undefined | null): boolean {
  return canReviewAlerts(role);
}

/** Permanent deletion of recorded alerts: Admin only */
export function canDeleteAlerts(role: UserRole | string | undefined | null): boolean {
  return isStrictAdmin(role);
}

/** User account, approval, and role permission management: Admin only */
export function canManageUsers(role: UserRole | string | undefined | null): boolean {
  return isStrictAdmin(role);
}

/** System configuration, thresholds, and authorized data-source settings: Admin only */
export function canManageSystemConfig(role: UserRole | string | undefined | null): boolean {
  return isStrictAdmin(role);
}

/** Audit log inspection: Admin only */
export function canViewAuditLogs(role: UserRole | string | undefined | null): boolean {
  return isStrictAdmin(role);
}

/** Map, approved environmental advisories, and notification subscriptions: all authenticated roles */
export function canViewMap(role: UserRole | string | undefined | null): boolean {
  return role === 'admin' || role === 'analyst' || role === 'public_user';
}

export function canViewClimateInfo(role: UserRole | string | undefined | null): boolean {
  return canViewMap(role);
}

/**
 * Server-side guard preventing unauthorized assignment of privileged roles.
 * - Self-registration may only request `public_user` or `analyst` (never `admin`).
 * - Admin role modifications may toggle non-admin users between `public_user` and `analyst`,
 *   and may never elevate an account to `admin` or demote an existing `admin` via user API.
 */
export function validateRoleAssignment(params: {
  context: 'signup' | 'admin_update';
  actorRole?: UserRole | string | null;
  targetCurrentRole?: UserRole | string | null;
  requestedRole: string;
}): { allowed: boolean; reason?: string } {
  const { context, actorRole, targetCurrentRole, requestedRole } = params;

  if (context === 'signup') {
    if (requestedRole === 'admin') {
      return { allowed: false, reason: 'Administrator accounts cannot be created through public registration.' };
    }
    if (requestedRole !== 'public_user' && requestedRole !== 'analyst') {
      return { allowed: false, reason: 'Invalid registration role. Must be public_user or analyst.' };
    }
    return { allowed: true };
  }

  // admin_update context
  if (!isStrictAdmin(actorRole)) {
    return { allowed: false, reason: 'Administrator access is required to modify user permissions.' };
  }
  if (targetCurrentRole === 'admin') {
    return { allowed: false, reason: 'Administrator account roles cannot be modified through this endpoint.' };
  }
  if (requestedRole === 'admin') {
    return { allowed: false, reason: 'Granting administrator privileges through the user management API is prohibited.' };
  }
  if (requestedRole !== 'public_user' && requestedRole !== 'analyst') {
    return { allowed: false, reason: 'Requested role must be public_user or analyst.' };
  }
  return { allowed: true };
}

export function getRoleLabel(role: UserRole | string | undefined | null): string {
  switch (role) {
    case 'admin':
      return 'Admin';
    case 'analyst':
      return 'Analyst';
    case 'public_user':
      return 'Public';
    default:
      return 'Unknown';
  }
}
