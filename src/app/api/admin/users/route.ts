import { authorize } from '@/lib/auth/session';
import { validateRoleAssignment } from '@/lib/auth/permissions';
import { hashPassword, validatePassword } from '@/lib/auth/password';
import { saveAuditLog } from '@/lib/audit';
import { NextResponse } from 'next/server';
import {
  createUser,
  deleteNonAdminUser,
  getAllUsers,
  getUserById,
  revokeUserSessions,
  updateNonAdminUserRole,
  updateUserApprovalStatus,
  updateUserDetails,
} from '@/lib/db/users-db';
import type { ApprovalStatus } from '@/lib/types/user';

const EMAIL_RE = /^[^<>\s@]+@[^<>\s@]+\.[^<>\s@]+$/;
const VALID_APPROVAL_STATUSES: readonly ApprovalStatus[] = ['pending', 'approved', 'rejected'];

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

export async function POST(request: Request) {
  try {
    const access = await authorize(request, ['admin']);
    if (access.error) return access.error;

    const body = await request.json().catch(() => null);
    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body?.password === 'string' ? body.password : '';
    const role = typeof body?.role === 'string' ? body.role : '';
    const organization = typeof body?.organization === 'string' ? body.organization.trim() : '';
    const approvalStatusRaw =
      typeof body?.approvalStatus === 'string' ? body.approvalStatus : 'approved';

    if (!name || name.length > 255) {
      return NextResponse.json({ error: 'Valid full name (1–255 characters) is required' }, { status: 400 });
    }
    if (!email || email.length > 255 || !EMAIL_RE.test(email)) {
      return NextResponse.json({ error: 'A valid email address is required' }, { status: 400 });
    }
    const pwErr = validatePassword(password);
    if (pwErr || password.length > 1024) {
      return NextResponse.json({ error: pwErr || 'Invalid password' }, { status: 400 });
    }
    if (organization.length > 255) {
      return NextResponse.json({ error: 'Organization must be 255 characters or fewer' }, { status: 400 });
    }

    const roleCheck = validateRoleAssignment({
      context: 'admin_update',
      actorRole: access.user.role,
      targetCurrentRole: 'public_user',
      requestedRole: role,
    });
    if (!roleCheck.allowed) {
      return NextResponse.json({ error: roleCheck.reason }, { status: 403 });
    }

    if (!VALID_APPROVAL_STATUSES.includes(approvalStatusRaw as ApprovalStatus)) {
      return NextResponse.json({ error: 'Invalid approval status' }, { status: 400 });
    }

    const passwordHash = await hashPassword(password);
    try {
      const created = await createUser(
        email,
        name,
        role as 'public_user' | 'analyst',
        passwordHash,
        {
          organization: organization || undefined,
          approvalStatus: approvalStatusRaw as ApprovalStatus,
        }
      );

      await saveAuditLog('user_created', {
        user: access.user.email,
        targetUserId: created.id,
        targetEmail: created.email,
        targetRole: created.role,
        approvalStatus: created.approvalStatus,
        details: `Administrator created ${created.role} account ${created.email} (${created.approvalStatus}).`,
        time: new Date().toISOString(),
      });

      return NextResponse.json(
        { user: created, message: `Created ${created.role} account for ${created.name}` },
        { status: 201 }
      );
    } catch (dbErr: unknown) {
      const code = (dbErr as { code?: string })?.code;
      if (code === '23505') {
        return NextResponse.json(
          { error: 'An account with that email and role already exists.' },
          { status: 409 }
        );
      }
      throw dbErr;
    }
  } catch (error: unknown) {
    console.error('[API Admin Users POST] Error:', error);
    return NextResponse.json({ error: 'Service unavailable' }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const access = await authorize(request, ['admin']);
    if (access.error) return access.error;
    const body = await request.json();
    const { userId, action, role } = body ?? {};

    if (!userId || !action) {
      return NextResponse.json(
        { error: 'userId and action are required' },
        { status: 400 }
      );
    }

    // 1. Full user detail edit (name, email, organization, optional password; and for non-admins: role & approval status)
    if (action === 'update') {
      const target = await getUserById(userId);
      if (!target) {
        return NextResponse.json({ error: 'User not found' }, { status: 404 });
      }

      const nextName = typeof body.name === 'string' ? body.name.trim() : '';
      const nextEmail = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      const nextOrgRaw = typeof body.organization === 'string' ? body.organization.trim() : '';
      const nextOrg = nextOrgRaw.length > 0 ? nextOrgRaw : null;
      const nextPassword = typeof body.password === 'string' ? body.password : '';

      if (!nextName || nextName.length > 255) {
        return NextResponse.json({ error: 'Valid full name (1–255 characters) is required' }, { status: 400 });
      }
      if (!nextEmail || nextEmail.length > 255 || !EMAIL_RE.test(nextEmail)) {
        return NextResponse.json({ error: 'A valid email address is required' }, { status: 400 });
      }
      if (nextOrg && nextOrg.length > 255) {
        return NextResponse.json({ error: 'Organization must be 255 characters or fewer' }, { status: 400 });
      }

      let passwordHash: string | undefined;
      if (nextPassword.length > 0) {
        if (nextPassword.length > 1024) {
          return NextResponse.json({ error: 'Password is too long' }, { status: 400 });
        }
        const pwErr = validatePassword(nextPassword);
        if (pwErr) {
          return NextResponse.json({ error: pwErr }, { status: 400 });
        }
        passwordHash = await hashPassword(nextPassword);
      }

      let nextRole: 'public_user' | 'analyst' | undefined;
      let nextApprovalStatus: ApprovalStatus | undefined;

      if (target.role === 'admin') {
        // Admin role and approval status remain server-protected
        if (typeof body.role === 'string' && body.role !== 'admin') {
          return NextResponse.json(
            { error: 'Administrator account roles cannot be modified through this endpoint.' },
            { status: 403 }
          );
        }
        if (typeof body.approvalStatus === 'string' && body.approvalStatus !== 'approved') {
          return NextResponse.json(
            { error: 'Administrator approval status cannot be downgraded.' },
            { status: 403 }
          );
        }
      } else {
        if (typeof body.role === 'string' && body.role !== target.role) {
          const check = validateRoleAssignment({
            context: 'admin_update',
            actorRole: access.user.role,
            targetCurrentRole: target.role,
            requestedRole: body.role,
          });
          if (!check.allowed) {
            return NextResponse.json({ error: check.reason }, { status: 403 });
          }
          nextRole = body.role as 'public_user' | 'analyst';
        }
        if (typeof body.approvalStatus === 'string') {
          if (!VALID_APPROVAL_STATUSES.includes(body.approvalStatus as ApprovalStatus)) {
            return NextResponse.json({ error: 'Invalid approval status' }, { status: 400 });
          }
          nextApprovalStatus = body.approvalStatus as ApprovalStatus;
        }
      }

      const roleChanged = Boolean(nextRole && nextRole !== target.role);
      const emailChanged = nextEmail !== target.email.toLowerCase();
      const statusChanged = Boolean(nextApprovalStatus && nextApprovalStatus !== target.approvalStatus);
      const passwordChanged = Boolean(passwordHash);
      const isEditingSelf = access.user.id === target.id;
      const revokeSessions =
        !isEditingSelf && (roleChanged || emailChanged || statusChanged || passwordChanged);

      try {
        const updated = await updateUserDetails(userId, {
          name: nextName,
          email: nextEmail,
          organization: nextOrg,
          role: nextRole,
          approvalStatus: nextApprovalStatus,
          passwordHash,
          revokeSessions,
        });
        if (!updated) {
          return NextResponse.json({ error: 'User could not be updated' }, { status: 404 });
        }

        const changedFields: string[] = [];
        if (nextName !== target.name) changedFields.push(`name (${target.name} → ${updated.name})`);
        if (emailChanged) changedFields.push(`email (${target.email} → ${updated.email})`);
        if ((target.organization ?? null) !== (updated.organization ?? null)) {
          changedFields.push(`organization (${target.organization || 'none'} → ${updated.organization || 'none'})`);
        }
        if (roleChanged) changedFields.push(`role (${target.role} → ${updated.role})`);
        if (statusChanged) changedFields.push(`status (${target.approvalStatus} → ${updated.approvalStatus})`);
        if (passwordChanged) changedFields.push('password reset');

        await saveAuditLog('user_updated', {
          user: access.user.email,
          targetUserId: userId,
          targetEmail: updated.email,
          changedFields,
          details:
            changedFields.length > 0
              ? `Updated ${updated.email}: ${changedFields.join(', ')}.`
              : `Saved account details for ${updated.email} (no field changes).`,
          time: new Date().toISOString(),
        });

        return NextResponse.json({
          user: updated,
          message: `Updated ${updated.name} successfully`,
        });
      } catch (dbErr: unknown) {
        const code = (dbErr as { code?: string })?.code;
        if (code === '23505') {
          return NextResponse.json(
            { error: 'Another account with that email and role already exists.' },
            { status: 409 }
          );
        }
        throw dbErr;
      }
    }

    // 1.5 Revoke all active sessions for a specific user
    if (action === 'revoke_sessions') {
      const target = await getUserById(userId);
      if (!target) {
        return NextResponse.json({ error: 'User not found' }, { status: 404 });
      }
      if (target.id === access.user.id) {
        return NextResponse.json(
          { error: 'Use Sign Out to end your own administrator session.' },
          { status: 400 }
        );
      }
      const revokedCount = await revokeUserSessions(userId);
      await saveAuditLog('user_sessions_revoked', {
        user: access.user.email,
        targetUserId: userId,
        targetEmail: target.email,
        revokedCount,
        details: `Administrator revoked ${revokedCount} active session(s) for ${target.email}.`,
        time: new Date().toISOString(),
      });
      return NextResponse.json({
        revokedCount,
        message: `Revoked ${revokedCount} active session(s) for ${target.name}`,
      });
    }

    // 2. Role permission assignment (public_user <-> analyst; never admin escalation/demotion)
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

    // 3. Pending Analyst approval / rejection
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

export async function DELETE(request: Request) {
  try {
    const access = await authorize(request, ['admin']);
    if (access.error) return access.error;

    const body = await request.json().catch(() => null);
    const userId = typeof body?.userId === 'string' ? body.userId : '';
    if (!userId) {
      return NextResponse.json({ error: 'userId is required' }, { status: 400 });
    }

    const target = await getUserById(userId);
    if (!target) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }
    if (target.role === 'admin' || target.id === access.user.id) {
      return NextResponse.json(
        { error: 'Administrator accounts cannot be deleted through this endpoint.' },
        { status: 403 }
      );
    }

    const deleted = await deleteNonAdminUser(userId);
    if (!deleted) {
      return NextResponse.json({ error: 'User could not be deleted' }, { status: 404 });
    }

    await saveAuditLog('user_deleted', {
      user: access.user.email,
      targetUserId: userId,
      targetEmail: deleted.email,
      targetRole: deleted.role,
      details: `Administrator deleted ${deleted.role} account ${deleted.email} (${deleted.name}).`,
      time: new Date().toISOString(),
    });

    return NextResponse.json({
      deleted,
      message: `Deleted account ${deleted.email}`,
    });
  } catch (error: unknown) {
    console.error('[API Admin Users DELETE] Error:', error);
    return NextResponse.json({ error: 'Service unavailable' }, { status: 500 });
  }
}
