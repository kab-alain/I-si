import { authorize } from '@/lib/auth/session';
import { NextResponse } from 'next/server';
import { getAllAlerts, saveAlert, acknowledgeAlert, deleteAlert } from '@/lib/db/alerts-db';
import { evaluateRiskAlerts } from '@/lib/alerts/alert-engine';
import { saveAuditLog } from '@/lib/audit';
import type { AlertEvaluationInput } from '@/lib/types/alerts';

export async function GET(request: Request) {
  try {
    const access = await authorize(request, ['admin']);
    if (access.error) return access.error;
    const alerts = await getAllAlerts();
    return NextResponse.json({ alerts });
  } catch (error: unknown) {
    console.error('[API Alerts GET]', error);
    return NextResponse.json({ error: 'Failed to fetch alerts' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const access = await authorize(request);
    if (access.error) return access.error;
    const body = await request.json();
    const { action } = body;

    if ((action === 'acknowledge' || action === 'delete') && access.user.role !== 'admin') {
      return NextResponse.json({ error: 'Administrator access required' }, { status: 403 });
    }
    if (action === 'acknowledge') {
      const { alertId } = body;
      if (!alertId) {
        return NextResponse.json({ error: 'alertId required' }, { status: 400 });
      }
      const updated = await acknowledgeAlert(alertId);
      if (!updated) {
        return NextResponse.json({ error: 'Alert not found' }, { status: 404 });
      }
      return NextResponse.json({ alert: updated });
    }

    if (action === 'delete') {
      const { alertId } = body;
      if (!alertId) {
        return NextResponse.json({ error: 'alertId required' }, { status: 400 });
      }
      const deleted = await deleteAlert(alertId);
      if (!deleted) {
        return NextResponse.json({ error: 'Alert not found' }, { status: 404 });
      }
      return NextResponse.json({ success: true });
    }

    // Evaluate and create alerts from risk scores
    const input = body as AlertEvaluationInput & { user?: string };
    if (
      input.lat === undefined ||
      input.lon === undefined ||
      input.floodScore === undefined ||
      input.droughtScore === undefined
    ) {
      return NextResponse.json(
        { error: 'lat, lon, floodScore, and droughtScore are required' },
        { status: 400 }
      );
    }

    if (![input.lat, input.lon, input.floodScore, input.droughtScore].every(Number.isFinite) ||
        Math.abs(input.lat) > 90 || Math.abs(input.lon) > 180 ||
        [input.floodScore, input.droughtScore].some(score => score < 0 || score > 1) ||
        (input.analysisType != null && input.analysisType !== 'assessment' && input.analysisType !== 'prediction') ||
        (input.method != null && (typeof input.method !== 'string' || input.method.length > 64)) ||
        (input.horizonDays != null && (!Number.isInteger(input.horizonDays) || input.horizonDays < 1 || input.horizonDays > 90)) ||
        (input.locationLabel != null && (typeof input.locationLabel !== 'string' || input.locationLabel.length > 120))) {
      return NextResponse.json({ error: 'Invalid environmental indicator' }, { status: 400 });
    }
    const newAlerts = evaluateRiskAlerts(input);
    // A personal indicator is not a reviewed public record.
    if (access.user.role === 'public_user') return NextResponse.json({ alerts: newAlerts, created: 0 });
    const savedAlerts = [];

    for (const alert of newAlerts) {
      const saved = await saveAlert(alert);
      savedAlerts.push(saved);

      await saveAuditLog(
        'alert_created',
        {
          user: access.user.email,
          analysisType: alert.analysisType,
          method: alert.method ?? null,
          horizonDays: alert.horizonDays ?? null,
          details: `[${alert.analysisType}] ${alert.type} alert: score ${alert.score}/100 at ${alert.location.lat}, ${alert.location.lon}`,
          time: new Date().toISOString()
        }
      );

      // Reviewed public delivery is handled separately from this indicative result.
    }

    return NextResponse.json({ alerts: savedAlerts, created: savedAlerts.length });
  } catch (error: unknown) {
    console.error('[API Alerts POST]', error);
    return NextResponse.json({ error: 'Failed to process alert' }, { status: 500 });
  }
}
