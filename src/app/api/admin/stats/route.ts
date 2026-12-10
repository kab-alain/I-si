import { authorize } from '@/lib/auth/session';
import { NextResponse } from 'next/server';
import { getSubscriptionStats } from '@/lib/db/google-sheets-db';
import { query } from '@/lib/db/postgres';

export async function GET(request: Request) {
  try {
    const access = await authorize(request, ['admin']);
    if (access.error) return access.error;

    const [stats, sessionCountRes, pendingAlertsRes] = await Promise.all([
      getSubscriptionStats(),
      query(`SELECT COUNT(*)::int AS n FROM auth_sessions WHERE otp_hash IS NULL AND expires_at > now()`),
      query(`SELECT COUNT(*)::int AS n FROM risk_alerts WHERE review_status = 'pending_review'`),
    ]);

    const emailConfigured = Boolean(
      (process.env.EMAIL_USER?.trim() && process.env.EMAIL_APP_PASSWORD?.trim()) ||
        process.env.SMTP_HOST?.trim()
    );
    const sentinelConfigured = Boolean(
      process.env.SENTINEL_CLIENT_ID?.trim() && process.env.SENTINEL_CLIENT_SECRET?.trim()
    );
    const openTopographyConfigured = Boolean(process.env.OPENTOPOGRAPHY_API_KEY?.trim());

    const systemHealth = {
      databaseConnected: true,
      emailConfigured,
      emailProviderLabel: process.env.SMTP_HOST?.trim() ? 'Custom SMTP' : 'Nodemailer (Gmail)',
      sentinelConfigured,
      openTopographyConfigured,
      activeSessions: sessionCountRes.rows[0]?.n ?? 0,
      pendingAlerts: pendingAlertsRes.rows[0]?.n ?? 0,
    };

    return NextResponse.json({ stats, systemHealth }, { status: 200 });
  } catch {
    console.error('[API Admin Stats] Statistics unavailable');
    return NextResponse.json(
      { error: 'Statistics unavailable' },
      { status: 500 }
    );
  }
}
