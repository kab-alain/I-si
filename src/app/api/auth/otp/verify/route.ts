import { NextResponse } from 'next/server';
import { consumeChallenge, startSession, wrongOrigin } from '@/lib/auth/session';
import { getUserByEmailAndRole } from '@/lib/db/users-db';
import { saveAuditLog } from '@/lib/audit';

export async function POST(request: Request) {
  if (wrongOrigin(request)) return NextResponse.json({ error: 'Origin denied' }, { status: 403 });
  const body = await request.json().catch(() => null);
  if (typeof body?.email !== 'string' || typeof body?.otp !== 'string' ||
      !['analyst', 'public_user'].includes(body?.role)) {
    return NextResponse.json({ error: 'Invalid verification details' }, { status: 400 });
  }
  try {
    const user = await getUserByEmailAndRole(body.email, body.role);
    if (!user || user.approvalStatus !== 'approved' || !(await consumeChallenge(request, user, body.otp.trim()))) {
      return NextResponse.json({ error: 'Invalid or expired verification challenge' }, { status: 401 });
    }
    await saveAuditLog('login', { user: user.email, details: 'Verified account login', time: new Date().toISOString() });
    return await startSession(user);
  } catch {
    return NextResponse.json({ error: 'Sign-in service unavailable' }, { status: 503 });
  }
}