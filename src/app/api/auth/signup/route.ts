import { NextResponse } from 'next/server';
import { createUser, getUserByEmailAndRole } from '@/lib/db/users-db';
import { hashPassword, validatePassword } from '@/lib/auth/password';
import { validateRoleAssignment } from '@/lib/auth/permissions';
import { takeBudget, wrongOrigin } from '@/lib/auth/session';
import { saveAuditLog } from '@/lib/audit';
import { UserRole } from '@/lib/types/user';

export async function POST(request: Request) {
  try {
    if (wrongOrigin(request)) {
      return NextResponse.json({ error: 'Origin denied' }, { status: 403 });
    }

    const { email, name, role, password, organization } = await request.json();

    if (
      typeof email !== 'string' ||
      email.length > 255 ||
      !/^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(email.trim()) ||
      typeof name !== 'string' ||
      !name.trim() ||
      name.length > 255 ||
      typeof role !== 'string' ||
      typeof password !== 'string' ||
      !password ||
      password.length > 1024 ||
      (organization != null && (typeof organization !== 'string' || organization.length > 255))
    ) {
      return NextResponse.json(
        { error: 'Email, name, password, and role are required fields' },
        { status: 400 }
      );
    }

    const roleCheck = validateRoleAssignment({ context: 'signup', requestedRole: role });
    if (!roleCheck.allowed) {
      return NextResponse.json(
        { error: roleCheck.reason ?? 'Invalid signup role' },
        { status: role === 'admin' ? 403 : 400 }
      );
    }

    const trimmedEmail = email.toLowerCase().trim();
    if (!(await takeBudget('signup', trimmedEmail, 5, 600))) {
      return NextResponse.json(
        { error: 'Too many registration attempts. Please try again later.' },
        { status: 429 }
      );
    }

    const passwordError = validatePassword(password);
    if (passwordError) {
      return NextResponse.json({ error: passwordError }, { status: 400 });
    }

    if (role === 'analyst' && !organization?.trim()) {
      return NextResponse.json(
        { error: 'Organization is required for analyst registration' },
        { status: 400 }
      );
    }

    const existingUser = await getUserByEmailAndRole(trimmedEmail, role as UserRole);
    if (existingUser) {
      return NextResponse.json(
        {
          error: `An account with this email already exists as a ${role === 'analyst' ? 'Analyst' : 'Public User'}`,
        },
        { status: 400 }
      );
    }

    const passwordHash = await hashPassword(password);
    // Server always controls approvalStatus (`pending` for analyst, `approved` for public_user)
    const newUser = await createUser(trimmedEmail, name.trim(), role as UserRole, passwordHash, {
      organization: role === 'analyst' ? organization.trim() : undefined,
      approvalStatus: role === 'analyst' ? 'pending' : 'approved',
    });

    await saveAuditLog('user_signup', {
      user: trimmedEmail,
      role: newUser.role,
      approvalStatus: newUser.approvalStatus,
      details: `New ${newUser.role} account registered (${newUser.approvalStatus}).`,
      time: new Date().toISOString(),
    });

    const message =
      role === 'analyst'
        ? 'Analyst account submitted. Please wait for admin approval before logging in.'
        : 'Account created successfully! Please log in.';

    return NextResponse.json(
      { message, user: newUser, requiresApproval: role === 'analyst' },
      { status: 201 }
    );
  } catch {
    console.error('[API Auth Signup] Registration failed');
    return NextResponse.json({ error: 'Registration unavailable' }, { status: 500 });
  }
}
