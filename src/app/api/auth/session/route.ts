import { NextResponse } from 'next/server';
import { currentUser, endSession, wrongOrigin } from '@/lib/auth/session';

export async function GET(request: Request) {
  return NextResponse.json({ user: await currentUser(request) }, { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function DELETE(request: Request) {
  if (wrongOrigin(request)) return NextResponse.json({ error: 'Origin denied' }, { status: 403 });
  return endSession(request);
}