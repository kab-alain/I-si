import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { registerHooks } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';

const ROOT = process.cwd();

registerHooks({
  resolve(specifier, context, nextResolve) {
    const resolveCandidate = (basePath) => {
      const candidates = [
        basePath,
        `${basePath}.ts`,
        `${basePath}.tsx`,
        `${basePath}.json`,
        path.join(basePath, 'index.ts'),
      ];
      for (const candidate of candidates) {
        if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
          return { url: pathToFileURL(candidate).href, shortCircuit: true };
        }
      }
      return null;
    };

    if (specifier.startsWith('@/')) {
      const hit = resolveCandidate(path.join(ROOT, 'src', specifier.slice(2)));
      if (hit) return hit;
    }

    if ((specifier.startsWith('./') || specifier.startsWith('../')) && context.parentURL?.startsWith('file:')) {
      const parentDir = path.dirname(fileURLToPath(context.parentURL));
      const hit = resolveCandidate(path.resolve(parentDir, specifier));
      if (hit) return hit;
    }

    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.startsWith('file:') && url.endsWith('.json')) {
      const filePath = fileURLToPath(url);
      if (filePath.startsWith(path.join(ROOT, 'data')) || filePath.startsWith(path.join(ROOT, 'src'))) {
        const raw = fs.readFileSync(filePath, 'utf8');
        return {
          format: 'module',
          source: `export default ${raw};`,
          shortCircuit: true,
        };
      }
    }
    return nextLoad(url, context);
  },
});

const permissions = await import('@/lib/auth/permissions');
const { hashPassword, verifyPassword, validatePassword } = await import('@/lib/auth/password');
const { evaluateRiskAlerts } = await import('@/lib/alerts/alert-engine');
const {
  canTransitionAlertReview,
  isAlertFreshForPublication,
  evaluateSubscriberEligibility,
  deliverApprovedAlertNotifications,
  buildDeliveryDedupeKey,
} = await import('@/lib/alerts/notification-workflow');
const { generateWeatherAlertEmail } = await import('@/lib/email/templates');

test('RBAC & Authentication: enforces Public, Analyst, and Admin role matrix and prevents privileged role escalation', async () => {
  // Public role
  assert.equal(permissions.canViewMap('public_user'), true);
  assert.equal(permissions.canViewClimateInfo('public_user'), true);
  assert.equal(permissions.canViewDashboard('public_user'), false);
  assert.equal(permissions.canPrepareReports('public_user'), false);
  assert.equal(permissions.canReviewAlerts('public_user'), false);
  assert.equal(permissions.canDeleteAlerts('public_user'), false);
  assert.equal(permissions.canManageUsers('public_user'), false);
  assert.equal(permissions.canManageSystemConfig('public_user'), false);
  assert.equal(permissions.canViewAuditLogs('public_user'), false);

  // Analyst role
  assert.equal(permissions.canViewMap('analyst'), true);
  assert.equal(permissions.canViewDashboard('analyst'), true);
  assert.equal(permissions.canPrepareReports('analyst'), true);
  assert.equal(permissions.canReviewAlerts('analyst'), true);
  assert.equal(permissions.isStrictAdmin('analyst'), false);
  assert.equal(permissions.canDeleteAlerts('analyst'), false);
  assert.equal(permissions.canManageUsers('analyst'), false);
  assert.equal(permissions.canManageSystemConfig('analyst'), false);
  assert.equal(permissions.canViewAuditLogs('analyst'), false);

  // Admin role
  assert.equal(permissions.isStrictAdmin('admin'), true);
  assert.equal(permissions.canViewDashboard('admin'), true);
  assert.equal(permissions.canReviewAlerts('admin'), true);
  assert.equal(permissions.canDeleteAlerts('admin'), true);
  assert.equal(permissions.canManageUsers('admin'), true);
  assert.equal(permissions.canManageSystemConfig('admin'), true);
  assert.equal(permissions.canViewAuditLogs('admin'), true);

  // Privilege escalation prevention
  assert.equal(
    permissions.validateRoleAssignment({ context: 'signup', requestedRole: 'admin' }).allowed,
    false
  );
  assert.equal(
    permissions.validateRoleAssignment({ context: 'signup', requestedRole: 'analyst' }).allowed,
    true
  );
  assert.equal(
    permissions.validateRoleAssignment({
      context: 'admin_update',
      actorRole: 'analyst',
      targetCurrentRole: 'public_user',
      requestedRole: 'analyst',
    }).allowed,
    false
  );
  assert.equal(
    permissions.validateRoleAssignment({
      context: 'admin_update',
      actorRole: 'admin',
      targetCurrentRole: 'analyst',
      requestedRole: 'admin',
    }).allowed,
    false
  );
  assert.equal(
    permissions.validateRoleAssignment({
      context: 'admin_update',
      actorRole: 'admin',
      targetCurrentRole: 'admin',
      requestedRole: 'public_user',
    }).allowed,
    false
  );
  assert.equal(
    permissions.validateRoleAssignment({
      context: 'admin_update',
      actorRole: 'admin',
      targetCurrentRole: 'public_user',
      requestedRole: 'analyst',
    }).allowed,
    true
  );

  // Password hashing & validation
  assert.ok(validatePassword('short'));
  assert.equal(validatePassword('StrongPass123!'), null);
  const hash = await hashPassword('StrongPass123!');
  assert.equal(await verifyPassword('StrongPass123!', hash), true);
  assert.equal(await verifyPassword('WrongPass123!', hash), false);
});

test('Alert engine: generates pending_review candidates only from valid, non-stale outputs with deterministic dedupeKey', () => {
  // Stale or null inputs produce zero alerts
  assert.deepEqual(
    evaluateRiskAlerts({
      lat: -2.5321,
      lon: 29.7147,
      floodScore: 0.92,
      droughtScore: 0.85,
      isStale: true,
    }),
    []
  );
  assert.deepEqual(
    evaluateRiskAlerts({
      lat: -2.5321,
      lon: 29.7147,
      floodScore: null,
      droughtScore: Number.NaN,
    }),
    []
  );

  // Valid prediction alert above threshold
  const alerts = evaluateRiskAlerts({
    lat: -2.5321,
    lon: 29.7147,
    floodScore: 0.86,
    droughtScore: 0.30,
    analysisId: 42,
    analysisType: 'prediction',
    method: 'ISI-flood-predict-7d-v1',
    horizonDays: 7,
    targetWindow: { from: '2026-12-06', to: '2026-12-12' },
    district: 'Huye',
    locationLabel: 'Huye District',
    userEmail: 'analyst@rema.rw',
  });

  assert.equal(alerts.length, 1);
  const a = alerts[0];
  assert.equal(a.type, 'flood');
  assert.equal(a.analysisType, 'prediction');
  assert.equal(a.analysisId, 42);
  assert.equal(a.horizonDays, 7);
  assert.equal(a.targetAt, '2026-12-12T23:59:59.000Z');
  assert.equal(a.reviewStatus, 'pending_review');
  assert.equal(a.dedupeKey, 'prediction:flood:huye:2026-12-06_2026-12-12');
  assert.match(a.message, /not an official Meteo Rwanda forecast/i);
});

test('Notification workflow: enforces Analyst approval gate, freshness limits, subscriber eligibility, dedupe, and failure recording', async () => {
  // Review state machine enforcement
  assert.equal(canTransitionAlertReview('pending_review', 'approved', 'public_user').allowed, false);
  assert.equal(canTransitionAlertReview('pending_review', 'approved', 'cron').allowed, false);
  assert.equal(canTransitionAlertReview('pending_review', 'published', 'analyst').allowed, false);
  assert.equal(canTransitionAlertReview('pending_review', 'published', 'admin').allowed, false);
  assert.equal(canTransitionAlertReview('rejected', 'published', 'admin').allowed, false);
  assert.equal(canTransitionAlertReview('pending_review', 'approved', 'analyst').allowed, true);
  assert.equal(canTransitionAlertReview('approved', 'published', 'analyst').allowed, true);
  assert.equal(canTransitionAlertReview('approved', 'published', 'cron').allowed, true);

  const now = new Date('2026-12-05T12:00:00.000Z');

  // Freshness checks
  const staleAssessmentAlert = {
    id: 'alert_old',
    analysisType: 'assessment',
    type: 'flood',
    severity: 'warning',
    score: 85,
    threshold: 80,
    message: 'Old alert',
    location: { lat: -2.5321, lon: 29.7147, label: 'Huye District' },
    district: 'Huye',
    reviewStatus: 'approved',
    dataFreshnessAsOf: '2026-11-10',
    createdAt: '2026-12-05T10:00:00.000Z',
    acknowledged: false,
  };
  assert.equal(isAlertFreshForPublication(staleAssessmentAlert, now, 10).fresh, false);

  const expiredPredictionAlert = {
    ...staleAssessmentAlert,
    id: 'alert_expired_pred',
    analysisType: 'prediction',
    targetWindow: { from: '2026-11-20', to: '2026-11-27' },
  };
  assert.equal(isAlertFreshForPublication(expiredPredictionAlert, now, 10).fresh, false);

  // Approved fresh prediction alert
  const approvedAlert = {
    id: 'alert_huye_01',
    analysisId: 101,
    analysisType: 'prediction',
    type: 'flood',
    severity: 'warning',
    score: 86,
    threshold: 80,
    method: 'ISI-flood-predict-7d-v1',
    horizonDays: 7,
    targetWindow: { from: '2026-12-06', to: '2026-12-12' },
    district: 'Huye',
    location: { lat: -2.5321, lon: 29.7147, label: 'Huye District' },
    message: 'Experimental 7-day flood indicator for Huye District.',
    reviewStatus: 'approved',
    reviewedByEmail: 'analyst@rema.rw',
    createdAt: '2026-12-05T10:00:00.000Z',
    acknowledged: false,
  };
  assert.equal(isAlertFreshForPublication(approvedAlert, now, 10).fresh, true);

  const basePrefs = {
    eventTypes: { heatWave: true, coldWave: false, drought: true, flood: true, storm: true, heavyRain: true },
    minSeverity: 'high',
    frequency: 'immediate',
  };

  const subscriptions = [
    // 1. Eligible Huye subscriber (succeeds)
    {
      id: 'sub_ok',
      email: 'citizen1@example.rw',
      coordinates: { lat: -2.5967, lon: 29.7392 },
      location: 'Huye District',
      preferences: basePrefs,
      isActive: true,
      createdAt: '2026-12-01T00:00:00.000Z',
      unsubscribeToken: 'tok1',
    },
    // 2. Duplicate recipient already delivered previously
    {
      id: 'sub_dup',
      email: 'already@example.rw',
      coordinates: { lat: -2.5321, lon: 29.7147 },
      location: 'Huye District',
      preferences: basePrefs,
      isActive: true,
      createdAt: '2026-12-01T00:00:00.000Z',
      unsubscribeToken: 'tok2',
    },
    // 3. Unverified subscriber
    {
      id: 'sub_unverified',
      email: 'unverified@example.rw',
      coordinates: { lat: -2.5321, lon: 29.7147 },
      location: 'Huye District',
      preferences: basePrefs,
      isActive: false,
      createdAt: '2026-12-01T00:00:00.000Z',
      unsubscribeToken: 'tok3',
    },
    // 4. Disabled flood preference
    {
      id: 'sub_noflood',
      email: 'droughtonly@example.rw',
      coordinates: { lat: -2.5321, lon: 29.7147 },
      location: 'Huye District',
      preferences: { ...basePrefs, eventTypes: { ...basePrefs.eventTypes, flood: false, heavyRain: false } },
      isActive: true,
      createdAt: '2026-12-01T00:00:00.000Z',
      unsubscribeToken: 'tok4',
    },
    // 5. Out-of-radius subscriber (Nyagatare, >150 km away)
    {
      id: 'sub_far',
      email: 'nyagatare@example.rw',
      coordinates: { lat: -1.2976, lon: 30.4057 },
      location: 'Nyagatare District',
      preferences: basePrefs,
      isActive: true,
      createdAt: '2026-12-01T00:00:00.000Z',
      unsubscribeToken: 'tok5',
    },
    // 6. Daily cadence recently notified 3 hours ago
    {
      id: 'sub_cadence',
      email: 'daily@example.rw',
      coordinates: { lat: -2.5321, lon: 29.7147 },
      location: 'Huye District',
      preferences: { ...basePrefs, frequency: 'daily' },
      isActive: true,
      lastNotified: '2026-12-05T09:00:00.000Z',
      createdAt: '2026-12-01T00:00:00.000Z',
      unsubscribeToken: 'tok6',
    },
    // 7. Eligible subscriber whose SMTP delivery fails
    {
      id: 'sub_fail',
      email: 'smtpfail@example.rw',
      coordinates: { lat: -2.5400, lon: 29.7200 },
      location: 'Huye District',
      preferences: basePrefs,
      isActive: true,
      createdAt: '2026-12-01T00:00:00.000Z',
      unsubscribeToken: 'tok7',
    },
  ];

  // Unapproved alert must be rejected by eligibility check
  const unapprovedCheck = evaluateSubscriberEligibility(
    { ...approvedAlert, reviewStatus: 'pending_review' },
    subscriptions[0],
    { now }
  );
  assert.equal(unapprovedCheck.eligible, false);

  const recorded = [];
  const notifiedIds = [];
  const existingDedupeKeys = new Set([
    buildDeliveryDedupeKey(approvedAlert.id, 'already@example.rw', 'email'),
  ]);

  const delivery = await deliverApprovedAlertNotifications(approvedAlert, subscriptions, {
    approvedByUserId: 'analyst-uuid-1',
    notificationRadiusKm: 35,
    existingDedupeKeys,
    now,
    sendEmail: async (sub) => {
      if (sub.email === 'smtpfail@example.rw') throw new Error('SMTP 550 mailbox unavailable');
      return true;
    },
    recordDelivery: async (rec) => {
      recorded.push(rec);
    },
    markLastNotified: async (id) => {
      notifiedIds.push(id);
    },
  });

  assert.equal(delivery.sent, 1);
  assert.equal(delivery.failed, 1);
  assert.equal(delivery.skippedDuplicate, 1);
  assert.equal(delivery.skippedIneligible, 4);
  assert.deepEqual(notifiedIds, ['sub_ok']);
  assert.equal(recorded.length, 2); // sent + failed persisted
  assert.equal(recorded.find((r) => r.recipientEmail === 'smtpfail@example.rw')?.status, 'failed');
  assert.match(
    recorded.find((r) => r.recipientEmail === 'smtpfail@example.rw')?.errorMessage ?? '',
    /SMTP 550/
  );

  // Email template anti-impersonation & XSS check
  const email = generateWeatherAlertEmail(
    [
      {
        type: 'flood',
        severity: 'high',
        event: 'Experimental 7-Day Flood Indicator (86/100)',
        description: '<script>evil()</script> Indicative Huye screen.',
        startDate: '2026-12-06',
        endDate: '2026-12-12',
      },
    ],
    subscriptions[0],
    'https://isi.example/unsubscribe?token=tok1'
  );
  assert.match(email.subject, /Analyst-Reviewed/i);
  assert.match(email.html, /Not an Official National Warning/i);
  assert.match(email.html, /Meteo Rwanda/i);
  assert.ok(!email.html.includes('<script>evil()</script>'));
});

test('Database schema & source security: all 5 logical entities mapped in PostgreSQL, zero Math.random in src, and server-side RBAC on all sensitive routes', () => {
  const schemaSrc = fs.readFileSync(path.join(ROOT, 'src/lib/db/postgres.ts'), 'utf8');
  assert.match(schemaSrc, /CREATE TABLE IF NOT EXISTS users/i);
  assert.match(schemaSrc, /CREATE TABLE IF NOT EXISTS environmental_analyses/i);
  assert.match(schemaSrc, /analysis_type VARCHAR\(20\) NOT NULL CHECK/i);
  assert.match(schemaSrc, /target_at TIMESTAMPTZ/i);
  assert.match(schemaSrc, /CREATE TABLE IF NOT EXISTS risk_alerts/i);
  assert.match(schemaSrc, /review_status VARCHAR\(24\) NOT NULL DEFAULT 'pending_review'/i);
  assert.match(schemaSrc, /analysis_id BIGINT REFERENCES environmental_analyses\(id\)/i);
  assert.match(schemaSrc, /CREATE TABLE IF NOT EXISTS notification_deliveries/i);
  assert.match(schemaSrc, /alert_id VARCHAR\(100\) NOT NULL REFERENCES risk_alerts\(id\)/i);
  assert.match(schemaSrc, /dedupe_key VARCHAR\(200\) NOT NULL UNIQUE/i);
  assert.match(schemaSrc, /CREATE TABLE IF NOT EXISTS system_settings/i);

  // Ensure alerts-db no longer reads/writes flat JSON files
  const alertsDbSrc = fs.readFileSync(path.join(ROOT, 'src/lib/db/alerts-db.ts'), 'utf8');
  assert.ok(
    !alertsDbSrc.includes("from 'fs'") && !alertsDbSrc.includes('writeFile'),
    'alerts-db must use PostgreSQL rather than flat-file JSON I/O'
  );

  // Verify ZERO Math.random calls in src/
  const walk = (dir) => {
    const out = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) out.push(...walk(full));
      else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
    }
    return out;
  };
  const randomHits = walk(path.join(ROOT, 'src')).filter((file) =>
    fs.readFileSync(file, 'utf8').includes('Math.random')
  );
  assert.deepEqual(randomHits, [], `Unexpected Math.random found in: ${randomHits.join(', ')}`);

  // Verify server-side RBAC guards on privileged API routes
  const adminUsersRoute = fs.readFileSync(path.join(ROOT, 'src/app/api/admin/users/route.ts'), 'utf8');
  const adminConfigRoute = fs.readFileSync(path.join(ROOT, 'src/app/api/admin/config/route.ts'), 'utf8');
  const adminStatsRoute = fs.readFileSync(path.join(ROOT, 'src/app/api/admin/stats/route.ts'), 'utf8');
  const auditLogsRoute = fs.readFileSync(path.join(ROOT, 'src/app/api/audit-logs/route.ts'), 'utf8');
  const alertsRoute = fs.readFileSync(path.join(ROOT, 'src/app/api/alerts/route.ts'), 'utf8');
  const sendNotifRoute = fs.readFileSync(path.join(ROOT, 'src/app/api/notifications/send/route.ts'), 'utf8');

  assert.match(adminUsersRoute, /authorize\(request, \['admin'\]\)/);
  assert.match(adminConfigRoute, /authorize\(request, \['admin'\]\)/);
  assert.match(adminStatsRoute, /authorize\(request, \['admin'\]\)/);
  assert.match(auditLogsRoute, /authorize\(request, \['admin'\]\)/);
  assert.match(alertsRoute, /canReviewAlerts\(access\.user\.role\)/);
  assert.match(alertsRoute, /canDeleteAlerts\(access\.user\.role\)/);
  assert.match(sendNotifRoute, /reviewStatus: 'approved'/);
  assert.ok(!sendNotifRoute.includes('fetchExtremeWeatherEvents'), 'Scheduled dispatch must deliver only analyst-approved alerts');
});
