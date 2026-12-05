/**
 * API Route: Deliver Analyst-Approved Environmental Risk Notifications (FR08).
 *
 * Protected by CRON_SECRET Bearer token.
 * Delivers ONLY analyst-approved (`review_status = 'approved'`) and fresh alerts
 * from PostgreSQL `risk_alerts` to eligible verified subscribers, enforcing
 * preferences, spatial proximity, cadence, duplicate suppression, and delivery logging.
 * Never auto-publishes unreviewed raw weather events or impersonates official warnings.
 */

import { NextRequest, NextResponse } from 'next/server';
import { getActiveSubscriptions, updateLastNotified } from '@/lib/db/google-sheets-db';
import { getAllAlerts, markAlertPublished } from '@/lib/db/alerts-db';
import {
  getSentDedupeKeysForAlert,
  recordNotificationDelivery,
} from '@/lib/db/notifications-db';
import { getSystemConfig } from '@/lib/db/settings-db';
import {
  deliverApprovedAlertNotifications,
  isAlertFreshForPublication,
} from '@/lib/alerts/notification-workflow';
import { sendWeatherAlertEmail } from '@/lib/email/mailer';
import { generateWeatherAlertEmail } from '@/lib/email/templates';
import { saveAuditLog } from '@/lib/audit';

const CRON_SECRET = process.env.CRON_SECRET;

export async function POST(request: NextRequest) {
  try {
    const authHeader = request.headers.get('authorization');
    if (!CRON_SECRET || authHeader !== `Bearer ${CRON_SECRET}`) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const config = await getSystemConfig();
    const approvedAlerts = await getAllAlerts({ reviewStatus: 'approved', limit: 100 });
    const subscriptions = await getActiveSubscriptions();
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

    let publishedAlerts = 0;
    let skippedStaleAlerts = 0;
    let sentCount = 0;
    let failedCount = 0;
    let skippedDuplicate = 0;
    let skippedIneligible = 0;

    for (const alert of approvedAlerts) {
      const freshness = isAlertFreshForPublication(alert, new Date(), config.maxDataLagDays);
      if (!freshness.fresh) {
        skippedStaleAlerts++;
        continue;
      }

      const sentDedupeKeys = await getSentDedupeKeysForAlert(alert.id);
      const delivery = await deliverApprovedAlertNotifications(alert, subscriptions, {
        notificationRadiusKm: config.notificationRadiusKm,
        existingDedupeKeys: sentDedupeKeys,
        sendEmail: async (subscription, emailAlert) => {
          const unsubscribeUrl = `${baseUrl}/api/notifications/unsubscribe?token=${subscription.unsubscribeToken}`;
          const emailContent = generateWeatherAlertEmail([emailAlert], subscription, unsubscribeUrl);
          return sendWeatherAlertEmail({
            to: subscription.email,
            subject: emailContent.subject,
            html: emailContent.html,
            text: emailContent.text,
            subscription,
            alerts: [emailAlert],
          });
        },
        recordDelivery: recordNotificationDelivery,
        markLastNotified: updateLastNotified,
      });

      await markAlertPublished(alert.id);
      publishedAlerts++;
      sentCount += delivery.sent;
      failedCount += delivery.failed;
      skippedDuplicate += delivery.skippedDuplicate;
      skippedIneligible += delivery.skippedIneligible;
    }

    await saveAuditLog('scheduled_notification_dispatch', {
      user: 'system-cron',
      approvedAlertsChecked: approvedAlerts.length,
      publishedAlerts,
      skippedStaleAlerts,
      sent: sentCount,
      failed: failedCount,
      skippedDuplicate,
      skippedIneligible,
      time: new Date().toISOString(),
    });

    return NextResponse.json({
      success: true,
      approvedAlertsChecked: approvedAlerts.length,
      publishedAlerts,
      skippedStaleAlerts,
      activeSubscriptions: subscriptions.length,
      sent: sentCount,
      failed: failedCount,
      skippedDuplicate,
      skippedIneligible,
    });
  } catch {
    console.error('[Notifications] Delivery job failed');
    return NextResponse.json({ error: 'Failed to send notifications' }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  return POST(request);
}
