import { NextResponse } from 'next/server';
import { authorize } from '@/lib/auth/session';
import { getMlModelRegistry, toPublicMlRegistrySummary } from '@/lib/db/models-db';

export async function GET(request: Request) {
  try {
    const access = await authorize(request, ['analyst', 'admin']);
    if (access.error) return access.error;

    const state = await getMlModelRegistry();
    return NextResponse.json({ registry: toPublicMlRegistrySummary(state) });
  } catch (error) {
    console.error('[API Models GET]', error);
    return NextResponse.json({ error: 'Failed to load ML model benchmarks' }, { status: 500 });
  }
}
