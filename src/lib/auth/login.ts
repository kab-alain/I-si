import { NextResponse } from 'next/server';
import { getUserByEmailAndRole } from '@/lib/db/users-db';
import { sendOTPEmail } from '@/lib/email/mailer';
import { saveAuditLog } from '@/lib/audit';
import { verifyPassword } from './password';
import { startChallenge, startSession, takeBudget, wrongOrigin } from './session';

export async function passwordLogin(request: Request, admin = false) {
  if (wrongOrigin(request)) return NextResponse.json({ error: 'Origin denied' }, { status: 403 });
  const body = await request.json().catch(() => null);
  const role = admin ? 'admin' : body?.role;
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = body?.password;
  if (!email || email.length > 255 || typeof password !== 'string' || !password.length || password.length > 1024 ||
      (!admin && role !== 'analyst' && role !== 'public_user')) {
    return NextResponse.json({ error: 'Invalid login details' }, { status: 400 });
  }
  try {
    const record = await getUserByEmailAndRole(email, role, true);
    if (!record?.passwordHash) return NextResponse.json({ error: 'Invalid login details' }, { status: 401 });
    if (!(await takeBudget('password', role + ':' + email, 10, 600))) {
      return NextResponse.json({ error: 'Too many attempts. Try again later.' }, { status: 429 });
    }
    if (!(await verifyPassword(password, record.passwordHash))) {
      return NextResponse.json({ error: 'Invalid login details' }, { status: 401 });
    }
    if (record.approvalStatus !== 'approved') {
      return NextResponse.json({ error: 'The account requires administrator approval' }, { status: 403 });
    }
    const { passwordHash, ...user } = record;
    void passwordHash;
    if (!admin) return await startChallenge(user, (code) => sendOTPEmail(email, code, role));
    await saveAuditLog('login', { user: email, details: 'Administrator login', time: new Date().toISOString() });
    return await startSession(user);
  } catch {
    return NextResponse.json({ error: 'Sign-in service unavailable' }, { status: 503 });
  }
}