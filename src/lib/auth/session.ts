import { createHash, createHmac, randomBytes, randomInt } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db/postgres';
import type { User, UserRole } from '@/lib/types/user';

const SESSION = 'isi_session';
const CHALLENGE = 'isi_login_challenge';
const sessionSeconds = 8 * 60 * 60;
const challengeSeconds = 5 * 60;
const digest = (text: string) => createHash('sha256').update(text).digest('hex');

function cookieValue(request: Request, name: string) {
  const value = new NextRequest(request.url, { headers: request.headers }).cookies.get(name)?.value;
  return value && /^[a-f0-9]{64}$/.test(value) ? value : null;
}

function setCookie(response: NextResponse, name: string, value: string, maxAge: number) {
  response.cookies.set(name, value, {
    httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge,
  });
  response.headers.set('Cache-Control', 'private, no-store');
}

export function wrongOrigin(request: Request) {
  const origin = request.headers.get('origin');
  return request.method !== 'GET' && origin !== null && origin !== new URL(request.url).origin;
}

export async function takeBudget(scope: string, identity: string, limit: number, seconds: number) {
  const result = await query(
    `INSERT INTO security_rate_limits AS b (bucket, hits, expires_at)
     VALUES ($1, 1, now() + $2 * interval '1 second')
     ON CONFLICT (bucket) DO UPDATE SET
       hits = CASE WHEN b.expires_at <= now() THEN 1 ELSE b.hits + 1 END,
       expires_at = CASE WHEN b.expires_at <= now() THEN EXCLUDED.expires_at ELSE b.expires_at END
     WHERE b.expires_at <= now() OR b.hits < $3 RETURNING hits`,
    [digest(scope + ':' + identity), seconds, limit],
  );
  return result.rows.length > 0;
}

export async function currentUser(request: Request): Promise<User | null> {
  const key = cookieValue(request, SESSION);
  if (!key) return null;
  const result = await query(
    `SELECT u.id, u.email, u.name, u.role, u.organization,
            u.approval_status AS "approvalStatus", u.created_at AS "createdAt"
     FROM auth_sessions s JOIN users u ON u.id = s.user_id AND u.role = s.role
     WHERE s.token_hash = $1 AND s.otp_hash IS NULL AND s.expires_at > now()
       AND u.approval_status = 'approved'`, [digest(key)],
  );
  return result.rows[0] ?? null;
}

export async function authorize(request: Request, roles?: readonly UserRole[]) {
  if (wrongOrigin(request)) return { error: NextResponse.json({ error: 'Origin denied' }, { status: 403 }) };
  const user = await currentUser(request);
  if (!user) return { error: NextResponse.json({ error: 'Sign in required' }, { status: 401 }) };
  if (roles && !roles.includes(user.role)) {
    return { error: NextResponse.json({ error: 'Permission denied' }, { status: 403 }) };
  }
  return { user };
}

async function storeToken(user: User, key: string, seconds: number, otpHash: string | null) {
  await query('DELETE FROM auth_sessions WHERE expires_at <= now()');
  await query('DELETE FROM security_rate_limits WHERE expires_at <= now()');
  await query(
    `INSERT INTO auth_sessions (token_hash, user_id, role, otp_hash, expires_at)
     VALUES ($1, $2, $3, $4, now() + $5 * interval '1 second')`,
    [digest(key), user.id, user.role, otpHash, seconds],
  );
}

export async function startChallenge(user: User, deliver: (code: string) => Promise<boolean>) {
  const key = randomBytes(32).toString('hex');
  const code = randomInt(100000, 1000000).toString();
  const hash = createHmac('sha256', key).update(code).digest('hex');
  await storeToken(user, key, challengeSeconds, hash);
  if (!(await deliver(code))) {
    await query('DELETE FROM auth_sessions WHERE token_hash = $1', [digest(key)]);
    return NextResponse.json({ error: 'Verification email could not be sent' }, { status: 503 });
  }
  const response = NextResponse.json({ requiresOTP: true, message: 'Verification code sent' });
  setCookie(response, CHALLENGE, key, challengeSeconds);
  return response;
}

export async function consumeChallenge(request: Request, user: User, code: string) {
  const key = cookieValue(request, CHALLENGE);
  if (!key || !/^\d{6}$/.test(code)) return false;
  const hash = createHmac('sha256', key).update(code).digest('hex');
  // Row-level serialization makes each guess count and allows only one successful redemption.
  const result = await query(
    `UPDATE auth_sessions SET attempts = attempts + 1,
       expires_at = CASE WHEN otp_hash = $3 THEN now() ELSE expires_at END
     WHERE token_hash = $1 AND user_id = $2 AND role = $4 AND otp_hash IS NOT NULL
       AND expires_at > now() AND attempts < 5 RETURNING otp_hash = $3 AS valid`,
    [digest(key), user.id, hash, user.role],
  );
  return result.rows[0]?.valid === true;
}

export async function startSession(user: User) {
  const key = randomBytes(32).toString('hex');
  await storeToken(user, key, sessionSeconds, null);
  const response = NextResponse.json({ user });
  setCookie(response, CHALLENGE, '', 0);
  setCookie(response, SESSION, key, sessionSeconds);
  return response;
}

export async function endSession(request: Request) {
  const keys = [cookieValue(request, SESSION), cookieValue(request, CHALLENGE)].filter((v): v is string => !!v);
  if (keys.length) await query('DELETE FROM auth_sessions WHERE token_hash = ANY($1::text[])', [keys.map(digest)]);
  const response = NextResponse.json({ signedOut: true });
  setCookie(response, SESSION, '', 0);
  setCookie(response, CHALLENGE, '', 0);
  return response;
}