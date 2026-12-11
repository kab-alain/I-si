import { NextResponse } from 'next/server';
import { authorize } from '@/lib/auth/session';
import {
  getLatestNationalRiskSnapshot,
  runNationalRiskScan,
} from '@/lib/server/national-risk-scan';
import { saveAuditLog } from '@/lib/audit';

export async function GET(request: Request) {
  try {
    const access = await authorize(request);
    if (access.error) return access.error;

    const snapshot = await getLatestNationalRiskSnapshot();
    return NextResponse.json({ snapshot });
  } catch (error) {
    console.error('[API National Assessment GET]', error);
    return NextResponse.json({ error: 'Failed to load national risk snapshot' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const access = await authorize(request, ['analyst', 'admin']);
    if (access.error) return access.error;

    const snapshot = await runNationalRiskScan({
      id: access.user.id,
      email: access.user.email,
    });

    await saveAuditLog('national_risk_scan', {
      user: access.user.email,
      districtCount: snapshot.districtCount,
      validCount: snapshot.validCount,
      highFloodCount: snapshot.highFloodCount,
      highDroughtCount: snapshot.highDroughtCount,
      queuedAlertsCount: snapshot.queuedAlertsCount,
      details: `Scanned ${snapshot.validCount}/${snapshot.districtCount} Rwanda districts (high flood: ${snapshot.highFloodCount}, high drought: ${snapshot.highDroughtCount}, alerts queued: ${snapshot.queuedAlertsCount}).`,
      time: new Date().toISOString(),
    });

    return NextResponse.json({
      snapshot,
      message: `Scanned ${snapshot.validCount}/${snapshot.districtCount} districts · ${snapshot.queuedAlertsCount} candidate alert(s) queued for analyst review`,
    });
  } catch (error) {
    console.error('[API National Assessment POST]', error);
    return NextResponse.json({ error: 'National 30-district scan failed' }, { status: 500 });
  }
}
