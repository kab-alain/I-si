import { authorize } from '@/lib/auth/session';
import { NextResponse } from 'next/server';
import { getSubscriptionStats } from '@/lib/db/google-sheets-db';

export async function GET(request: Request) {
  try {
    const access = await authorize(request, ['admin']);
    if (access.error) return access.error;
    const stats = await getSubscriptionStats();
    return NextResponse.json({ stats }, { status: 200 });
  } catch {
    console.error('[API Admin Stats] Statistics unavailable');
    return NextResponse.json(
      { error: 'Statistics unavailable' },
      { status: 500 }
    );
  }
}
