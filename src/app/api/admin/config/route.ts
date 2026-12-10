import { NextResponse } from 'next/server';
import { authorize } from '@/lib/auth/session';
import {
  DEFAULT_SYSTEM_CONFIG,
  getSystemConfig,
  updateSystemConfig,
  type AuthorizedDataSourceSetting,
} from '@/lib/db/settings-db';
import { saveAuditLog } from '@/lib/audit';

export async function GET(request: Request) {
  try {
    const access = await authorize(request, ['admin']);
    if (access.error) return access.error;

    const config = await getSystemConfig();
    return NextResponse.json({ config, defaults: DEFAULT_SYSTEM_CONFIG });
  } catch (error) {
    console.error('[API Admin Config GET]', error);
    return NextResponse.json({ error: 'Failed to load system configuration' }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const access = await authorize(request, ['admin']);
    if (access.error) return access.error;

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid configuration payload' }, { status: 400 });
    }

    const patch: {
      thresholds?: { flood: number; drought: number };
      maxDataLagDays?: number;
      notificationRadiusKm?: number;
      authorizedDataSources?: AuthorizedDataSourceSetting[];
    } = {};

    if (body.thresholds !== undefined) {
      const flood = Number(body.thresholds?.flood);
      const drought = Number(body.thresholds?.drought);
      if (
        !Number.isInteger(flood) ||
        flood < 30 ||
        flood > 99 ||
        !Number.isInteger(drought) ||
        drought < 30 ||
        drought > 99
      ) {
        return NextResponse.json(
          { error: 'Thresholds must be integer values between 30 and 99' },
          { status: 400 }
        );
      }
      patch.thresholds = { flood, drought };
    }

    if (body.maxDataLagDays !== undefined) {
      const lag = Number(body.maxDataLagDays);
      if (!Number.isInteger(lag) || lag < 1 || lag > 30) {
        return NextResponse.json(
          { error: 'maxDataLagDays must be an integer between 1 and 30' },
          { status: 400 }
        );
      }
      patch.maxDataLagDays = lag;
    }

    if (body.notificationRadiusKm !== undefined) {
      const radius = Number(body.notificationRadiusKm);
      if (!Number.isFinite(radius) || radius < 5 || radius > 150) {
        return NextResponse.json(
          { error: 'notificationRadiusKm must be between 5 and 150 km' },
          { status: 400 }
        );
      }
      patch.notificationRadiusKm = Math.round(radius);
    }

    if (body.authorizedDataSources !== undefined) {
      if (!Array.isArray(body.authorizedDataSources) || body.authorizedDataSources.length > 20) {
        return NextResponse.json(
          { error: 'Invalid authorizedDataSources list' },
          { status: 400 }
        );
      }
      const valid = body.authorizedDataSources.every(
        (ds: unknown) =>
          typeof ds === 'object' &&
          ds !== null &&
          typeof (ds as AuthorizedDataSourceSetting).id === 'string' &&
          typeof (ds as AuthorizedDataSourceSetting).name === 'string' &&
          typeof (ds as AuthorizedDataSourceSetting).enabled === 'boolean' &&
          typeof (ds as AuthorizedDataSourceSetting).role === 'string' &&
          typeof (ds as AuthorizedDataSourceSetting).resolution === 'string' &&
          typeof (ds as AuthorizedDataSourceSetting).license === 'string'
      );
      if (!valid) {
        return NextResponse.json(
          { error: 'Malformed data-source configuration entry' },
          { status: 400 }
        );
      }
      patch.authorizedDataSources = body.authorizedDataSources;
    }

    const updated = await updateSystemConfig(patch, {
      id: access.user.id,
      email: access.user.email,
    });

    await saveAuditLog('system_config_updated', {
      user: access.user.email,
      thresholds: updated.thresholds,
      maxDataLagDays: updated.maxDataLagDays,
      notificationRadiusKm: updated.notificationRadiusKm,
      details: `Administrator updated system configuration (flood=${updated.thresholds.flood}, drought=${updated.thresholds.drought}, maxLag=${updated.maxDataLagDays}d, radius=${updated.notificationRadiusKm}km).`,
      time: new Date().toISOString(),
    });

    return NextResponse.json({ config: updated });
  } catch (error) {
    console.error('[API Admin Config PATCH]', error);
    return NextResponse.json({ error: 'Failed to update system configuration' }, { status: 500 });
  }
}
