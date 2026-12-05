import { authorize } from '@/lib/auth/session';
import { validateRoleAssignment } from '@/lib/auth/permissions';
import { saveAuditLog } from '@/lib/audit';
import { NextResponse } from 'next/server';
import {
  getAllUsers,
  getUserById,
  updateNonAdminUserRole,
  updateUserApprovalStatus,
} from '@/lib/db/users-db';
import type { ApprovalStatus } from '@/lib/types/user';

export async function GET(request: Request) {
  try {
    const access = await authorize(request, ['admin']);
    if (access.error) return access.error;
    await saveAuditLog('FETCH_USERS', {
      user: access.user.email,
      route: '/api/admin/users',
      time: new Date().toISOString(),
    });
    const users = await getAllUsers();
    return NextResponse.json({ users }, { status: 200 });
  } catch (error: unknown) {
    console.error('[API Admin Users] Error:', error);
    return NextResponse.json({ error: 'Service unavailable' }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const access = await authorize(request, ['admin']);
    if (access.error) return access.error;
    const { userId, action, role } = await request.json();

    if (!userId || !action) {
      return NextResponse.json(
        { error: 'userId and action are required' },
        { status: 400 }
      );
    }

    // 1. Role permission assignment (public_user <-> analyst; never admin escalation/demotion)
    if (action === 'set_role') {
      if (typeof role !== 'string') {
        return NextResponse.json({ error: 'Target role is required' }, { status: 400 });
      }
      const target = await getUserById(userId);
      if (!target) {
        return NextResponse.json({ error: 'User not found' }, { status: 404 });
      }

      const check = validateRoleAssignment({
        context: 'admin_update',
        actorRole: access.user.role,
        targetCurrentRole: target.role,
        requestedRole: role,
      });
      if (!check.allowed) {
        return NextResponse.json({ error: check.reason }, { status: 403 });
      }

      const updated = await updateNonAdminUserRole(
        userId,
        role as 'public_user' | 'analyst'
      );
      if (!updated) {
        return NextResponse.json({ error: 'User role could not be updated' }, { status: 404 });
      }

      await saveAuditLog('user_role_updated', {
        user: access.user.email,
        targetUserId: userId,
        targetEmail: updated.email,
        previousRole: target.role,
        newRole: updated.role,
        details: `Administrator changed ${updated.email} role from ${target.role} to ${updated.role}.`,
        time: new Date().toISOString(),
      });

      return NextResponse.json({
        user: updated,
        message: `Updated ${updated.name} role to ${updated.role}`,
      });
    }

    // 2. Pending Analyst approval / rejection
    let approvalStatus: ApprovalStatus;
    if (action === 'approve') {
      approvalStatus = 'approved';
    } else if (action === 'reject') {
      approvalStatus = 'rejected';
    } else {
      return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
    }

    const updated = await updateUserApprovalStatus(userId, approvalStatus);
    if (!updated) {
      return NextResponse.json({ error: 'Analyst user not found' }, { status: 404 });
    }

    await saveAuditLog(`analyst_${action}d`, {
      user: access.user.email,
      targetUserId: userId,
      targetEmail: updated.email,
      details: `Administrator ${action}d analyst account ${updated.email}.`,
      time: new Date().toISOString(),
    });

    return NextResponse.json({
      user: updated,
      message: `Account ${action}d successfully`,
    });
  } catch (error: unknown) {
    console.error('[API Admin Users PATCH] Error:', error);
    return NextResponse.json({ error: 'Service unavailable' }, { status: 500 });
  }
}
