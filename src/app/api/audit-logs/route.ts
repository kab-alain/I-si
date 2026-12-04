import { authorize } from '@/lib/auth/session';
import { NextResponse } from 'next/server';
import { getAuditLogs } from '@/lib/db/audit-logs-db';
import { saveAuditLog } from '@/lib/audit';


export async function GET(request: Request) {
  try {
    const access = await authorize(request, ['admin']);
    if (access.error) return access.error;
    const { searchParams } = new URL(request.url);
    const limit = Math.max(1, Math.min(200, Number(searchParams.get('limit')) || 200));
    const logs = await getAuditLogs(limit);
    return NextResponse.json({ logs });
  } catch (error: unknown) {
    console.error('[API Audit Logs GET]', error);
    return NextResponse.json({ error: 'Failed to fetch audit logs' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const access = await authorize(request);
    if (access.error) return access.error;
    const user = access.user.email;
    const { action, details } = await request.json();

    if (!user || !action) {
      return NextResponse.json(
        { error: 'user and action are required' },
        { status: 400 }
      );
    }

    if (action !== 'report_download' || (details != null && (typeof details !== 'string' || details.length > 500))) {
      return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
    }

    await saveAuditLog(action, { user, details, time: new Date().toISOString() });
    return NextResponse.json({ log: { action, user, details, timestamp: new Date().toISOString() } });
  } catch (error: unknown) {
    console.error('[API Audit Logs POST]', error);
    return NextResponse.json({ error: 'Failed to create audit log' }, { status: 500 });
  }
}
