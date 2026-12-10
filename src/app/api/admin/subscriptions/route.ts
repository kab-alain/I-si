import { NextResponse } from 'next/server';
import { authorize } from '@/lib/auth/session';
import { query } from '@/lib/db/postgres';
import { saveAuditLog } from '@/lib/audit';

const VALID_FREQUENCIES = new Set(['immediate', 'daily', 'weekly']);

export async function GET(request: Request) {
  try {
    const access = await authorize(request, ['admin']);
    if (access.error) return access.error;

    const res = await query(
      `SELECT id, email, lat, lon, location, district, channel, preferences,
              is_active AS "isActive",
              created_at AS "createdAt",
              verified_at AS "verifiedAt",
              last_notified AS "lastNotified"
       FROM subscriptions
       ORDER BY created_at DESC
       LIMIT 300`
    );

    const subscriptions = res.rows.map((row) => ({
      id: String(row.id),
      email: String(row.email),
      lat: Number(row.lat),
      lon: Number(row.lon),
      location: row.location ? String(row.location) : null,
      district: row.district ? String(row.district) : null,
      channel: row.channel ? String(row.channel) : 'email',
      preferences:
        typeof row.preferences === 'string' ? JSON.parse(row.preferences) : row.preferences ?? {},
      isActive: Boolean(row.isActive),
      createdAt: row.createdAt ? new Date(row.createdAt).toISOString() : null,
      verifiedAt: row.verifiedAt ? new Date(row.verifiedAt).toISOString() : null,
      lastNotified: row.lastNotified ? new Date(row.lastNotified).toISOString() : null,
    }));

    return NextResponse.json({ subscriptions });
  } catch (error) {
    console.error('[API Admin Subscriptions GET]', error);
    return NextResponse.json({ error: 'Failed to load subscriptions' }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const access = await authorize(request, ['admin']);
    if (access.error) return access.error;

    const body = await request.json().catch(() => null);
    const id = typeof body?.id === 'string' ? body.id : '';
    const action = typeof body?.action === 'string' ? body.action : '';

    if (!id || !action) {
      return NextResponse.json({ error: 'id and action are required' }, { status: 400 });
    }

    const existing = await query('SELECT * FROM subscriptions WHERE id = $1', [id]);
    if (existing.rows.length === 0) {
      return NextResponse.json({ error: 'Subscription not found' }, { status: 404 });
    }
    const row = existing.rows[0];

    if (action === 'activate') {
      await query(
        `UPDATE subscriptions
         SET is_active = true, verified_at = COALESCE(verified_at, CURRENT_TIMESTAMP)
         WHERE id = $1`,
        [id]
      );
      await saveAuditLog('subscription_updated', {
        user: access.user.email,
        subscriptionId: id,
        email: row.email,
        details: `Administrator manually verified and activated subscription for ${row.email}.`,
        time: new Date().toISOString(),
      });
      return NextResponse.json({ message: `Activated subscription for ${row.email}` });
    }

    if (action === 'deactivate') {
      await query(`UPDATE subscriptions SET is_active = false WHERE id = $1`, [id]);
      await saveAuditLog('subscription_updated', {
        user: access.user.email,
        subscriptionId: id,
        email: row.email,
        details: `Administrator deactivated subscription for ${row.email}.`,
        time: new Date().toISOString(),
      });
      return NextResponse.json({ message: `Deactivated subscription for ${row.email}` });
    }

    if (action === 'set_frequency') {
      const frequency = typeof body?.frequency === 'string' ? body.frequency : '';
      if (!VALID_FREQUENCIES.has(frequency)) {
        return NextResponse.json({ error: 'Invalid frequency' }, { status: 400 });
      }
      const prefs =
        typeof row.preferences === 'string' ? JSON.parse(row.preferences) : row.preferences ?? {};
      const nextPrefs = { ...prefs, frequency };
      await query(`UPDATE subscriptions SET preferences = $1 WHERE id = $2`, [
        JSON.stringify(nextPrefs),
        id,
      ]);
      await saveAuditLog('subscription_updated', {
        user: access.user.email,
        subscriptionId: id,
        email: row.email,
        frequency,
        details: `Administrator updated notification cadence for ${row.email} to ${frequency}.`,
        time: new Date().toISOString(),
      });
      return NextResponse.json({ message: `Updated ${row.email} frequency to ${frequency}` });
    }

    return NextResponse.json({ error: 'Unsupported subscription action' }, { status: 400 });
  } catch (error) {
    console.error('[API Admin Subscriptions PATCH]', error);
    return NextResponse.json({ error: 'Failed to update subscription' }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const access = await authorize(request, ['admin']);
    if (access.error) return access.error;

    const body = await request.json().catch(() => null);
    const id = typeof body?.id === 'string' ? body.id : '';
    if (!id) {
      return NextResponse.json({ error: 'id is required' }, { status: 400 });
    }

    const res = await query(
      `DELETE FROM subscriptions WHERE id = $1 RETURNING id, email`,
      [id]
    );
    if (res.rows.length === 0) {
      return NextResponse.json({ error: 'Subscription not found' }, { status: 404 });
    }

    const deleted = res.rows[0];
    await saveAuditLog('subscription_deleted', {
      user: access.user.email,
      subscriptionId: id,
      email: deleted.email,
      details: `Administrator removed alert subscription for ${deleted.email}.`,
      time: new Date().toISOString(),
    });

    return NextResponse.json({ message: `Deleted subscription for ${deleted.email}` });
  } catch (error) {
    console.error('[API Admin Subscriptions DELETE]', error);
    return NextResponse.json({ error: 'Failed to delete subscription' }, { status: 500 });
  }
}
