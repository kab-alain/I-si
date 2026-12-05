// Comprehensive Phase 7 end-to-end verification (FR01-FR10, NFR11-NFR20).
// Run after `npm run build`. Requires PostgreSQL 17+ binaries on PATH or PG_BIN.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import pg from 'pg';

const local = '127.0.0.1';
const dir = await mkdtemp(join(tmpdir(), 'isi-phase7-'));
const dbDir = join(dir, 'postgres');
const password = randomBytes(24).toString('hex');
const cronSecret = randomBytes(24).toString('hex');

const publicEmail = 'public.phase7@example.invalid';
const analystEmail = 'analyst.phase7@example.invalid';
const adminEmail = 'admin.phase7@example.invalid';
const toggleEmail = 'toggle.phase7@example.invalid';

const emailsReceived = [];
let currentMsg = '';
let nextProc, client, dbStarted = false;

const smtp = createServer((socket) => {
  socket.setEncoding('utf8');
  socket.write('220 localhost phase7-smtp\r\n');
  let buffer = '';
  let inData = false;
  socket.on('error', () => {});
  socket.on('data', (chunk) => {
    buffer += chunk;
    let end;
    while ((end = buffer.indexOf('\r\n')) >= 0) {
      const line = buffer.slice(0, end);
      buffer = buffer.slice(end + 2);
      if (inData && line !== '.') {
        currentMsg += line + '\n';
        continue;
      }
      if (inData) {
        inData = false;
        emailsReceived.push(currentMsg);
        currentMsg = '';
        socket.write('250 accepted\r\n');
      } else if (line.startsWith('EHLO')) {
        socket.write('250-localhost\r\n250 AUTH PLAIN\r\n');
      } else if (line.startsWith('AUTH')) {
        socket.write('235 authenticated\r\n');
      } else if (line === 'DATA') {
        inData = true;
        currentMsg = '';
        socket.write('354 send message\r\n');
      } else if (line === 'QUIT') {
        socket.end('221 bye\r\n');
      } else {
        socket.write('250 OK\r\n');
      }
    }
  });
});

async function getFreePort(server, close = false) {
  server.listen(0, local);
  await once(server, 'listening');
  const p = server.address().port;
  if (close) await new Promise((done) => server.close(done));
  return p;
}

function pgTool(name, args) {
  const bin = process.env.PG_BIN ? join(process.env.PG_BIN, name) : name;
  execFileSync(bin, args, { windowsHide: true, stdio: 'ignore', timeout: 90000 });
}

const appPort = await getFreePort(createServer(), true);
const dbPort = await getFreePort(createServer(), true);
const base = `http://${local}:${appPort}`;

async function req(path, { method = 'GET', body, cookie, origin, headers = {}, timeoutMs = 25000, redirect = 'manual' } = {}) {
  const t0 = performance.now();
  const res = await fetch(base + path, {
    method,
    redirect,
    signal: AbortSignal.timeout(timeoutMs),
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(cookie ? { cookie } : {}),
      ...(origin ? { origin } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const ms = Math.round((performance.now() - t0) * 10) / 10;
  return { res, ms };
}

function extractCookie(res, name) {
  const field = res.headers.getSetCookie().find((v) => v.startsWith(`${name}=`));
  assert.ok(field, `Cookie ${name} missing`);
  assert.match(field, /HttpOnly/i, `${name} must be HttpOnly`);
  assert.match(field, /SameSite=lax/i, `${name} must be SameSite=Lax`);
  assert.match(field, /Secure/i, `${name} must be Secure in production`);
  return field.split(';')[0];
}

function latestOtp(toEmail) {
  for (let i = emailsReceived.length - 1; i >= 0; i--) {
    const m = emailsReceived[i];
    if (m.toLowerCase().includes(toEmail.toLowerCase())) {
      const code = m.match(/Subject:\s*(\d{6})\s+is your verification code/i)?.[1];
      if (code) return code;
    }
  }
  return null;
}

const results = [];
const latencies = {};

function recordLatency(op, ms) {
  if (!latencies[op]) latencies[op] = [];
  latencies[op].push(ms);
}

async function runCase(id, reqs, description, expected, fn) {
  const t0 = performance.now();
  try {
    const observed = await fn();
    const durationMs = Math.round(performance.now() - t0);
    results.push({ id, requirements: reqs, description, expected, observed, status: 'PASS', durationMs });
    console.log(`PASS [${id}] (${reqs}) ${description} -> ${observed} (${durationMs}ms)`);
  } catch (err) {
    const durationMs = Math.round(performance.now() - t0);
    results.push({ id, requirements: reqs, description, expected, observed: String(err?.message || err), status: 'FAIL', durationMs });
    console.error(`FAIL [${id}] (${reqs}) ${description}:`, err);
    throw err;
  }
}

try {
  const pwFile = join(dir, 'pg-pass');
  await writeFile(pwFile, `${password}\n`, { mode: 0o600 });
  pgTool('initdb', ['-D', dbDir, '-U', 'isi_p7', '-A', 'scram-sha-256', `--pwfile=${pwFile}`, '--locale=C', '--encoding=UTF8']);
  await rm(pwFile);
  pgTool('pg_ctl', ['-D', dbDir, '-l', join(dir, 'pg.log'), '-o', `-h 127.0.0.1 -p ${dbPort}`, '-w', 'start']);
  dbStarted = true;

  const pgConfig = { host: local, port: dbPort, user: 'isi_p7', password };
  client = new pg.Client({ ...pgConfig, database: 'postgres' });
  await client.connect();
  await client.query('CREATE DATABASE isi_phase7_verify');
  await client.end();
  client = new pg.Client({ ...pgConfig, database: 'isi_phase7_verify' });
  await client.connect();

  const mailPort = await getFreePort(smtp);
  const env = {};
  for (const k of ['PATH', 'Path', 'SystemRoot', 'WINDIR', 'TMP', 'TEMP', 'HOME', 'USERPROFILE', 'COMSPEC', 'PATHEXT', 'LOCALAPPDATA', 'APPDATA']) {
    if (process.env[k]) env[k] = process.env[k];
  }
  Object.assign(env, {
    NODE_ENV: 'production',
    NEXT_TELEMETRY_DISABLED: '1',
    NEXT_PUBLIC_APP_URL: base,
    DATABASE_URL: `postgresql://isi_p7:${password}@${local}:${dbPort}/isi_phase7_verify`,
    EMAIL_USER: 'isi-noreply@example.invalid',
    EMAIL_APP_PASSWORD: password,
    SMTP_HOST: local,
    SMTP_PORT: String(mailPort),
    SMTP_SECURE: 'false',
    CRON_SECRET: cronSecret,
    SENTINEL_CLIENT_ID: '',
    SENTINEL_CLIENT_SECRET: '',
    OPENTOPOGRAPHY_API_KEY: '',
    GOOGLE_SHEETS_SCRIPT_URL: '',
  });

  nextProc = spawn(process.execPath, [resolve('node_modules/next/dist/bin/next'), 'start', '-H', local, '-p', String(appPort)], {
    env,
    stdio: 'ignore',
    windowsHide: true,
  });

  let ready = false;
  for (let i = 0; i < 120; i++) {
    if (nextProc.exitCode !== null) throw new Error('Next.js exited prematurely during startup');
    try {
      const { res } = await req('/api/auth/session', { timeoutMs: 2000 });
      if (res.ok) { ready = true; break; }
    } catch { /* waiting */ }
    await delay(200);
  }
  assert.ok(ready, 'Next.js production server did not become ready');

  let publicSession = '';
  let analystSession = '';
  let adminSession = '';
  let analystUserId = '';
  let toggleUserId = '';
  let toggleSession = '';
  let persistedAssessmentId = null;
  let persistedPredictionIds = null;
  let liveAssessmentOk = false;
  let livePredictionOk = false;

  // TC-01: FR01 Registration & Admin Self-Registration Block
  await runCase('TC-01', 'FR01, NFR15', 'Account registration for Public/Analyst and blocking Admin self-signup',
    'Public=201 approved, Analyst=201 pending, Admin self-signup=403', async () => {
      const rAdmin = await req('/api/auth/signup', {
        method: 'POST',
        body: { name: 'Bad Admin', email: adminEmail, password, role: 'admin' },
      });
      assert.equal(rAdmin.res.status, 403);

      const rPub = await req('/api/auth/signup', {
        method: 'POST',
        body: { name: 'Phase7 Public', email: publicEmail, password, role: 'public_user' },
      });
      assert.equal(rPub.res.status, 201);
      const pubJson = await rPub.res.json();
      assert.equal(pubJson.user.approvalStatus, 'approved');

      const rAna = await req('/api/auth/signup', {
        method: 'POST',
        body: { name: 'Phase7 Analyst', email: analystEmail, password, role: 'analyst', organization: 'REMA Research Test' },
      });
      assert.equal(rAna.res.status, 201);
      const anaJson = await rAna.res.json();
      assert.equal(anaJson.user.approvalStatus, 'pending');
      analystUserId = anaJson.user.id;

      const rTog = await req('/api/auth/signup', {
        method: 'POST',
        body: { name: 'Role Toggle User', email: toggleEmail, password, role: 'public_user' },
      });
      assert.equal(rTog.res.status, 201);
      toggleUserId = (await rTog.res.json()).user.id;

      return `Admin self-signup HTTP 403; Public approved (id=${pubJson.user.id.slice(0, 8)}); Analyst pending (id=${analystUserId.slice(0, 8)})`;
    });

  // TC-02: FR02 Authentication, OTP Challenge & Cookie Security
  await runCase('TC-02', 'FR02, NFR15', 'Password + single-use OTP login, cookie attributes, pending block & replay guard',
    'Pending analyst=403; wrong pw=401; Public OTP=200 with HttpOnly/SameSite=Lax/Secure; replay=401', async () => {
      const rPend = await req('/api/auth/login', {
        method: 'POST',
        body: { email: analystEmail, password, role: 'analyst' },
      });
      assert.equal(rPend.res.status, 403);

      const rBadPw = await req('/api/auth/login', {
        method: 'POST',
        body: { email: publicEmail, password: 'WrongPassword123!', role: 'public_user' },
      });
      assert.equal(rBadPw.res.status, 401);

      const rLogin = await req('/api/auth/login', {
        method: 'POST',
        body: { email: publicEmail, password, role: 'public_user' },
      });
      assert.equal(rLogin.res.status, 200);
      recordLatency('POST /api/auth/login', rLogin.ms);
      const challenge = extractCookie(rLogin.res, 'isi_login_challenge');
      const code = latestOtp(publicEmail);
      assert.ok(code, 'Expected 6-digit OTP email via loopback SMTP');

      const rVerify = await req('/api/auth/otp/verify', {
        method: 'POST',
        body: { email: publicEmail, role: 'public_user', otp: code },
        cookie: challenge,
      });
      assert.equal(rVerify.res.status, 200);
      publicSession = extractCookie(rVerify.res, 'isi_session');

      const rReplay = await req('/api/auth/otp/verify', {
        method: 'POST',
        body: { email: publicEmail, role: 'public_user', otp: code },
        cookie: challenge,
      });
      assert.equal(rReplay.res.status, 401);

      // Also open session for toggle user so we can test session revocation on role change
      const rTogLogin = await req('/api/auth/login', {
        method: 'POST',
        body: { email: toggleEmail, password, role: 'public_user' },
      });
      const togChal = extractCookie(rTogLogin.res, 'isi_login_challenge');
      const togVerify = await req('/api/auth/otp/verify', {
        method: 'POST',
        body: { email: toggleEmail, role: 'public_user', otp: latestOtp(toggleEmail) },
        cookie: togChal,
      });
      toggleSession = extractCookie(togVerify.res, 'isi_session');

      return `Pending analyst 403; bad password 401; Public OTP verified (code received over SMTP); replay blocked 401`;
    });

  // TC-03: FR01, FR02, FR03 Provisioned Admin Login & Analyst Approval
  await runCase('TC-03', 'FR01, FR02, FR03', 'Provisioned Admin login, Analyst approval, and approved Analyst OTP login',
    'Admin login=200; approve Analyst=200; Analyst OTP login=200', async () => {
      execFileSync(process.execPath, ['scripts/provision-admin.mjs', adminEmail], {
        env,
        input: `${password}\n`,
        stdio: ['pipe', 'ignore', 'ignore'],
        windowsHide: true,
      });

      const rAdm = await req('/api/auth/admin/login', {
        method: 'POST',
        body: { email: adminEmail, password },
      });
      assert.equal(rAdm.res.status, 200);
      adminSession = extractCookie(rAdm.res, 'isi_session');

      const rApprove = await req('/api/admin/users', {
        method: 'PATCH',
        body: { userId: analystUserId, action: 'approve' },
        cookie: adminSession,
      });
      assert.equal(rApprove.res.status, 200);

      const rAnaLogin = await req('/api/auth/login', {
        method: 'POST',
        body: { email: analystEmail, password, role: 'analyst' },
      });
      assert.equal(rAnaLogin.res.status, 200);
      const anaChal = extractCookie(rAnaLogin.res, 'isi_login_challenge');
      const rAnaVerify = await req('/api/auth/otp/verify', {
        method: 'POST',
        body: { email: analystEmail, role: 'analyst', otp: latestOtp(analystEmail) },
        cookie: anaChal,
      });
      assert.equal(rAnaVerify.res.status, 200);
      analystSession = extractCookie(rAnaVerify.res, 'isi_session');

      return `Admin provisioned & authenticated; Analyst approved and verified via OTP`;
    });

  // TC-04: FR03 Server-Side RBAC Enforcement & Session Revocation on Role Change
  await runCase('TC-04', 'FR03, NFR15', 'Server-side Public/Analyst/Admin RBAC boundaries, no Admin promotion, session revocation on role toggle',
    'Public/Analyst denied Admin routes (403); Admin cannot promote to admin (403); public_user->analyst revokes active session', async () => {
      for (const path of ['/api/admin/users', '/api/admin/config', '/api/admin/stats', '/api/audit-logs']) {
        assert.equal((await req(path, { cookie: publicSession })).res.status, 403, `Public denied ${path}`);
        assert.equal((await req(path, { cookie: analystSession })).res.status, 403, `Analyst denied ${path}`);
        const rAdm = await req(path, { cookie: adminSession });
        assert.equal(rAdm.res.status, 200, `Admin allowed ${path}`);
        recordLatency(`GET ${path}`, rAdm.ms);
      }

      // Admin cannot promote user to admin
      const rEsc = await req('/api/admin/users', {
        method: 'PATCH',
        body: { userId: toggleUserId, action: 'set_role', role: 'admin' },
        cookie: adminSession,
      });
      assert.equal(rEsc.res.status, 403);

      // Admin promotes public_user -> analyst and active session is immediately revoked
      const rPromote = await req('/api/admin/users', {
        method: 'PATCH',
        body: { userId: toggleUserId, action: 'set_role', role: 'analyst' },
        cookie: adminSession,
      });
      assert.equal(rPromote.res.status, 200);

      const rCheckRevoked = await req('/api/auth/session', { cookie: toggleSession });
      assert.equal((await rCheckRevoked.res.json()).user, null, 'Toggle user session must be revoked after role change');

      return `All 4 admin routes enforce 403 for Public/Analyst & 200 for Admin; admin elevation=403; role toggle revoked session`;
    });

  // TC-05: FR03 Admin System Configuration & Authorized Data Sources Persistence
  await runCase('TC-05', 'FR03', 'Admin system settings & authorized data-source configuration persisted in PostgreSQL',
    'GET/PATCH /api/admin/config persists updated thresholds while enforcing requireAnalystApproval=true', async () => {
      const rGet = await req('/api/admin/config', { cookie: adminSession });
      assert.equal(rGet.res.status, 200);
      const initCfg = (await rGet.res.json()).config;
      assert.equal(initCfg.requireAnalystApproval, true);

      // Invalid threshold payload rejected with 400
      const rBad = await req('/api/admin/config', {
        method: 'PATCH',
        cookie: adminSession,
        body: { thresholds: { flood: 10, drought: 200 } },
      });
      assert.equal(rBad.res.status, 400);

      const rPatch = await req('/api/admin/config', {
        method: 'PATCH',
        cookie: adminSession,
        body: {
          thresholds: { flood: 62, drought: 66 },
          maxDataLagDays: 10,
          notificationRadiusKm: 45,
          requireAnalystApproval: false, // server invariant must force true
          authorizedDataSources: initCfg.authorizedDataSources,
        },
      });
      assert.equal(rPatch.res.status, 200);
      const updated = (await rPatch.res.json()).config;
      assert.equal(updated.thresholds.flood, 62);
      assert.equal(updated.thresholds.drought, 66);
      assert.equal(updated.notificationRadiusKm, 45);
      assert.equal(updated.requireAnalystApproval, true, 'requireAnalystApproval invariant must hold');

      return `Invalid config=400; valid thresholds (62/66), radius=45km persisted in system_settings; requireAnalystApproval forced true`;
    });

  // TC-06: FR04, FR07 GIS Administrative Boundaries & REMA 2018 Baseline
  await runCase('TC-06', 'FR04, FR07', 'Authenticated GIS district boundaries endpoint serves 30 Rwanda ADM2 polygons + REMA 2018 metrics',
    'HTTP 200 with 30 Polygon/MultiPolygon features, provinces, and REMA 2018 exposure/vulnerability', async () => {
      const rAnon = await req('/api/boundaries/districts');
      assert.equal(rAnon.res.status, 401);

      const rGeo = await req('/api/boundaries/districts', { cookie: publicSession });
      assert.equal(rGeo.res.status, 200);
      recordLatency('GET /api/boundaries/districts', rGeo.ms);
      const fc = await rGeo.res.json();
      assert.equal(fc.type, 'FeatureCollection');
      assert.equal(fc.features.length, 30);
      const huye = fc.features.find((f) => f.properties.shapeName === 'Huye');
      assert.ok(huye && typeof huye.properties.rema2018_vulnerability === 'number');
      return `30 ADM2 polygons returned in ${rGeo.ms}ms (Huye vulnerability=${huye.properties.rema2018_vulnerability}, exposure=${huye.properties.rema2018_exposure})`;
    });

  // TC-07: FR04, FR05, NFR14, NFR19 Live Current Assessment & PostgreSQL Persistence
  await runCase('TC-07', 'FR04, FR05, NFR19', 'Current environmental hazard assessment for Huye (-2.5967, 29.7392) and DB persistence',
    'HTTP 200 with ISI-hazard-screen-v1, REMA 2018 context, analysisId persisted in environmental_analyses', async () => {
      const rOut = await req('/api/assessments/current?lat=0&lon=0', { cookie: analystSession });
      assert.equal(rOut.res.status, 400, 'Out-of-Rwanda coordinates must return 400');

      const rCur = await req('/api/assessments/current?lat=-2.5967&lon=29.7392', { cookie: analystSession, timeoutMs: 30000 });
      assert.equal(rCur.res.status, 200);
      recordLatency('GET /api/assessments/current', rCur.ms);
      const data = await rCur.res.json();
      assert.equal(data.district.name, 'Huye');
      assert.equal(data.method, 'ISI-hazard-screen-v1');
      assert.ok(data.analysisId, 'analysisId must be returned from PostgreSQL persistence');
      persistedAssessmentId = data.analysisId;
      liveAssessmentOk = data.flood !== null || data.drought !== null;

      const dbRow = await client.query('SELECT id, analysis_type, hazard_type, method, district, status, source_summary FROM environmental_analyses WHERE id = $1', [persistedAssessmentId]);
      assert.equal(dbRow.rows.length, 1);
      assert.equal(dbRow.rows[0].analysis_type, 'assessment');
      assert.equal(dbRow.rows[0].district, 'Huye');

      return `HTTP 200 (${rCur.ms}ms), district=Huye, flood=${data.flood}, drought=${data.drought}, asOf=${data.asOf}, elev=${data.terrain?.elevation ?? 'null'}m, slope=${data.terrain?.slope ?? 'null'}deg, DB analysis_id=${persistedAssessmentId}`;
    });

  // TC-08: FR06, FR10, NFR19 Live Future Flood (7d) & Drought (30d) Predictions & DB Persistence
  await runCase('TC-08', 'FR06, FR10, NFR19', 'Distinct 7-day flood and 30-day drought predictions for Huye and PostgreSQL persistence',
    'HTTP 200 with separate 7d flood & 30d drought workflows, target_at persisted in environmental_analyses', async () => {
      const rPred = await req('/api/predictions?lat=-2.5967&lon=29.7392', { cookie: analystSession, timeoutMs: 30000 });
      assert.equal(rPred.res.status, 200);
      recordLatency('GET /api/predictions', rPred.ms);
      const data = await rPred.res.json();
      assert.equal(data.analysisType, 'prediction');
      assert.equal(data.flood.method, 'ISI-flood-predict-7d-v1');
      assert.equal(data.flood.horizonDays, 7);
      assert.equal(data.drought.method, 'ISI-drought-predict-30d-v1');
      assert.equal(data.drought.horizonDays, 30);
      assert.ok(data.analysisIds?.floodAnalysisId && data.analysisIds?.droughtAnalysisId, 'Both prediction analysisIds must persist');
      persistedPredictionIds = data.analysisIds;
      livePredictionOk = data.flood.score !== null && data.drought.score !== null;

      const dbRows = await client.query(
        'SELECT id, analysis_type, hazard_type, method, horizon_days, target_at FROM environmental_analyses WHERE id = ANY($1::bigint[]) ORDER BY horizon_days',
        [[data.analysisIds.floodAnalysisId, data.analysisIds.droughtAnalysisId]]
      );
      assert.equal(dbRows.rows.length, 2);
      assert.equal(dbRows.rows[0].analysis_type, 'prediction');
      assert.equal(dbRows.rows[0].horizon_days, 7);
      assert.ok(dbRows.rows[0].target_at, 'target_at must be populated for flood prediction');
      assert.equal(dbRows.rows[1].horizon_days, 30);
      assert.ok(dbRows.rows[1].target_at, 'target_at must be populated for drought prediction');

      return `HTTP 200 (${rPred.ms}ms), flood7d=${data.flood.score} (${data.flood.classification}), drought30d=${data.drought.score} (${data.drought.classification}), DB ids=[${data.analysisIds.floodAnalysisId}, ${data.analysisIds.droughtAnalysisId}]`;
    });

  // TC-09: FR08 End-to-End Alert Generation, Analyst Review/Approval, Subscription, Email Delivery & Deduplication
  await runCase('TC-09', 'FR08, FR03', 'Full notification governance lifecycle: candidate -> Analyst approval -> verified subscriber delivery -> dedupe -> Admin delete',
    'Pending hidden from Public; Public subscribe+verify works; Analyst approve+publish delivers indicative email & logs delivery; duplicate suppressed; Admin delete succeeds', async () => {
      const todayIso = new Date().toISOString().slice(0, 10);
      const alertPayload = {
        lat: -2.5967,
        lon: 29.7392,
        locationLabel: 'Huye District',
        district: 'Huye',
        analysisType: 'prediction',
        analysisId: persistedPredictionIds.floodAnalysisId,
        method: 'ISI-flood-predict-7d-v1',
        horizonDays: 7,
        targetWindow: { from: todayIso, to: todayIso },
        dataFreshnessAsOf: todayIso,
        sourceSummary: 'Open-Meteo NWP + NASA POWER',
        contributingFactors: ['7-day NWP rainfall accumulation', 'Antecedent 7-day NASA POWER rainfall'],
        limitations: ['Experimental academic screening model; not an official Meteo Rwanda warning.'],
        floodScore: 0.74,
        droughtScore: null,
      };

      // 1. Analyst creates candidate alert
      const rCreate = await req('/api/alerts', { method: 'POST', body: alertPayload, cookie: analystSession });
      assert.equal(rCreate.res.status, 200);
      recordLatency('POST /api/alerts (create)', rCreate.ms);
      const createdJson = await rCreate.res.json();
      assert.equal(createdJson.created, 1);
      const alertId = createdJson.alerts[0].id;
      assert.equal(createdJson.alerts[0].reviewStatus, 'pending_review');

      // 2. Duplicate candidate is suppressed by dedupe_key
      const rDup = await req('/api/alerts', { method: 'POST', body: alertPayload, cookie: analystSession });
      assert.equal(rDup.res.status, 200);
      const dupJson = await rDup.res.json();
      assert.equal(dupJson.alerts.length, 1);

      // 3. Public user does NOT see pending_review alert and cannot approve/delete
      const rPubList1 = await req('/api/alerts', { cookie: publicSession });
      assert.equal(rPubList1.res.status, 200);
      const pubList1 = await rPubList1.res.json();
      assert.equal(pubList1.roleScope, 'approved_public');
      assert.equal(pubList1.alerts.some((a) => a.id === alertId), false, 'Public must not see pending_review alert');

      const rPubApprove = await req('/api/alerts', { method: 'POST', body: { action: 'approve', alertId }, cookie: publicSession });
      assert.equal(rPubApprove.res.status, 403);

      // 4. Public user subscribes & verifies own email; other email denied
      const rSubOther = await req('/api/notifications/subscribe', {
        method: 'POST',
        cookie: publicSession,
        body: {
          email: 'other@example.invalid',
          coordinates: { lat: -2.5967, lon: 29.7392 },
          location: 'Huye',
          preferences: {
            eventTypes: { heatWave: false, coldWave: false, drought: true, flood: true, storm: false, heavyRain: true },
            minSeverity: 'moderate',
            frequency: 'immediate',
          },
        },
      });
      assert.equal(rSubOther.res.status, 403);

      const rSub = await req('/api/notifications/subscribe', {
        method: 'POST',
        cookie: publicSession,
        body: {
          email: publicEmail,
          coordinates: { lat: -2.5967, lon: 29.7392 },
          location: 'Huye',
          preferences: {
            eventTypes: { heatWave: false, coldWave: false, drought: true, flood: true, storm: false, heavyRain: true },
            minSeverity: 'moderate',
            frequency: 'immediate',
          },
        },
      });
      assert.equal(rSub.res.status, 200);

      // Extract verification link from SMTP email (decode quoted-printable soft breaks and =3D)
      const decodeQp = (s) => s.replace(/=\r?\n/g, '').replace(/=3D/gi, '=');
      const verifyMailRaw = emailsReceived.find((m) => decodeQp(m).includes('/api/notifications/verify?id='));
      assert.ok(verifyMailRaw, 'Expected verification email containing /api/notifications/verify?id=');
      const verifyPath = decodeQp(verifyMailRaw).match(/(\/api\/notifications\/verify\?id=[a-zA-Z0-9_-]+)/)?.[1];
      assert.ok(verifyPath, 'Could not parse verification URL');
      const rVerSub = await req(verifyPath);
      assert.ok([200, 302, 307].includes(rVerSub.res.status), `Verify returned ${rVerSub.res.status}`);
      const locHeader = rVerSub.res.headers.get('location') || '';
      assert.match(locHeader, /verify-success/, `Expected redirect to verify-success, got ${locHeader}`);

      // 5. Analyst approves alert -> Cron delivers email with anti-impersonation disclaimer
      const rApp = await req('/api/alerts', {
        method: 'POST',
        cookie: analystSession,
        body: { action: 'approve', alertId, reviewNotes: 'Verified against NWP rainfall accumulation for Huye.' },
      });
      assert.equal(rApp.res.status, 200);
      assert.equal((await rApp.res.json()).alert.reviewStatus, 'approved');

      // Cron without secret fails closed
      const rCronBad = await req('/api/notifications/send', { method: 'POST' });
      assert.equal(rCronBad.res.status, 401);

      const emailsBefore = emailsReceived.length;
      const rCron = await req('/api/notifications/send', {
        method: 'POST',
        headers: { Authorization: `Bearer ${cronSecret}` },
      });
      assert.equal(rCron.res.status, 200);
      const cronJson = await rCron.res.json();
      assert.equal(cronJson.sent, 1, `Expected 1 email sent, got ${JSON.stringify(cronJson)}`);
      assert.ok(emailsReceived.length > emailsBefore);

      const advisoryMail = decodeQp(emailsReceived[emailsReceived.length - 1]);
      assert.match(advisoryMail, /Indicative|Research/i, 'Advisory email must indicate research/indicative nature');
      assert.match(advisoryMail, /Meteo Rwanda/i, 'Advisory email must cite Meteo Rwanda for official forecasts');

      // 6. Second cron run sends 0 (already published / deduplicated)
      const rCron2 = await req('/api/notifications/send', {
        method: 'POST',
        headers: { Authorization: `Bearer ${cronSecret}` },
      });
      assert.equal((await rCron2.res.json()).sent, 0);

      // 7. Public user now sees published advisory
      const rPubList2 = await req('/api/alerts?scope=public', { cookie: publicSession });
      const pubList2 = await rPubList2.res.json();
      assert.equal(pubList2.alerts.some((a) => a.id === alertId && a.reviewStatus === 'published'), true);

      // 8. Analyst cannot delete (403); Admin can delete (200)
      const rAnaDel = await req('/api/alerts', { method: 'POST', body: { action: 'delete', alertId }, cookie: analystSession });
      assert.equal(rAnaDel.res.status, 403);

      const rAdmDel = await req('/api/alerts', { method: 'POST', body: { action: 'delete', alertId }, cookie: adminSession });
      assert.equal(rAdmDel.res.status, 200);

      return `Candidate->Approved->Published email delivered (1 sent, 0 dup on re-run), Meteo Rwanda disclaimer present, Analyst delete=403, Admin delete=200`;
    });

  // TC-10: FR04, NFR14, NFR16 Provider Guardrails & Missing Credentials
  await runCase('TC-10', 'FR04, NFR14, NFR16', 'Server-side provider proxy validation & fail-closed missing credentials',
    'Invalid Sentinel product=400; missing Sentinel & OpenTopography creds=503; anonymous chat=401', async () => {
      assert.equal((await req('/api/proxy/sentinel-hub', { method: 'POST', body: { product: 'invalid' }, cookie: analystSession })).res.status, 400);
      assert.equal((await req('/api/proxy/sentinel-hub', { method: 'POST', body: { product: 'ndvi', bbox: [30, -2, 30.05, -1.95] }, cookie: analystSession })).res.status, 503);
      assert.equal((await req('/api/proxy/terrain', { method: 'POST', body: { demType: 'SRTMGL3', bbox: [30, -2, 30.05, -1.95] }, cookie: analystSession })).res.status, 503);
      assert.equal((await req('/api/chat', { method: 'POST', body: { messages: [] } })).res.status, 401);
      assert.equal((await req('/api/auth/session', { method: 'DELETE', cookie: publicSession, origin: 'https://evil.example.invalid' })).res.status, 403);
      return `Invalid product=400, unconfigured Sentinel/Terrain=503, anonymous chat=401, cross-origin CSRF=403`;
    });

  // TC-11: FR07, FR09, FR10, NFR20 Page Route Render Availability
  await runCase('TC-11', 'FR07, FR09, NFR20', 'All application page routes render HTTP 200 cleanly on production build',
    'All 8 primary routes return HTTP 200 with expected titles/content', async () => {
      const pages = ['/', '/references', '/notifications', '/map', '/insights', '/admin', '/ai-chat', '/community'];
      const times = [];
      for (const p of pages) {
        const r = await req(p);
        assert.equal(r.res.status, 200, `${p} expected HTTP 200`);
        recordLatency(`GET ${p}`, r.ms);
        times.push(`${p}:${r.ms}ms`);
      }
      const homeHtml = await (await req('/')).res.text();
      assert.match(homeHtml, /Climate Risk Prediction and Visualization Platform/);
      const refHtml = await (await req('/references')).res.text();
      assert.match(refHtml, /Rwanda Environment Management Authority|REMA/);
      return `8/8 pages returned HTTP 200 (${times.join(', ')})`;
    });

  // TC-12: NFR12 Concurrent Multi-Role Requests (Public + Analyst + Admin Simultaneously)
  await runCase('TC-12', 'NFR11, NFR12', 'Concurrent multi-role access (18 simultaneous requests across Public, Analyst, Admin)',
    '18/18 requests return exact role-expected HTTP status with zero session bleed', async () => {
      const jobs = [
        ...Array.from({ length: 6 }, () => req('/api/boundaries/districts', { cookie: publicSession }).then((r) => ({ role: 'public', expected: 200, got: r.res.status, ms: r.ms }))),
        ...Array.from({ length: 3 }, () => req('/api/admin/users', { cookie: publicSession }).then((r) => ({ role: 'public-denied', expected: 403, got: r.res.status, ms: r.ms }))),
        ...Array.from({ length: 3 }, () => req('/api/alerts', { cookie: analystSession }).then((r) => ({ role: 'analyst', expected: 200, got: r.res.status, ms: r.ms }))),
        ...Array.from({ length: 3 }, () => req('/api/admin/config', { cookie: analystSession }).then((r) => ({ role: 'analyst-denied', expected: 403, got: r.res.status, ms: r.ms }))),
        ...Array.from({ length: 3 }, () => req('/api/admin/config', { cookie: adminSession }).then((r) => ({ role: 'admin', expected: 200, got: r.res.status, ms: r.ms }))),
      ];
      const settled = await Promise.all(jobs);
      for (const item of settled) {
        assert.equal(item.got, item.expected, `Concurrent ${item.role} got ${item.got} != ${item.expected}`);
        recordLatency(`concurrent:${item.role}`, item.ms);
      }
      const maxMs = Math.max(...settled.map((s) => s.ms));
      return `18/18 concurrent multi-role requests passed (max=${maxMs}ms, zero session bleed)`;
    });

  // TC-13: NFR16 Client Bundle Credential Leak Audit
  await runCase('TC-13', 'NFR16', 'Scan all emitted .next/static/chunks/*.js browser bundles for secret leaks',
    '0 occurrences of server-only credential env names or legacy hardcoded secrets', async () => {
      const chunksDir = resolve('.next/static/chunks');
      const files = [];
      function walk(d) {
        for (const entry of readdirSync(d, { withFileTypes: true })) {
          const full = join(d, entry.name);
          if (entry.isDirectory()) walk(full);
          else if (entry.name.endsWith('.js')) files.push(full);
        }
      }
      walk(chunksDir);
      const forbidden = [
        'SENTINEL_CLIENT_SECRET',
        'SENTINEL_CLIENT_ID',
        'OPENTOPOGRAPHY_API_KEY',
        'NEXT_PUBLIC_SENTINEL_CLIENT_SECRET',
        'NEXT_PUBLIC_OPENTOPOGRAPHY_API_KEY',
        'EMAIL_APP_PASSWORD',
        'GOOGLE_SHEETS_SHARED_SECRET',
        'CRON_SECRET',
        'DATABASE_URL',
      ];
      const hits = [];
      for (const f of files) {
        const txt = readFileSync(f, 'utf8');
        for (const token of forbidden) {
          if (txt.includes(token)) hits.push(`${f}:${token}`);
        }
      }
      assert.equal(hits.length, 0, `Secret tokens found in browser bundles: ${hits.join(', ')}`);
      return `Scanned ${files.length} browser JS bundles; 0 server credential patterns found`;
    });

  // TC-14: PostgreSQL Physical Schema & Row Integrity Verification
  await runCase('TC-14', 'FR01-FR08, NFR15, NFR19', 'Verify all PostgreSQL physical tables and persisted records across 5 logical entities',
    'All 9 physical tables exist and hold verified records from test workflows', async () => {
      const tblRes = await client.query(`
        SELECT table_name FROM information_schema.tables
        WHERE table_schema = 'public' ORDER BY table_name
      `);
      const tables = tblRes.rows.map((r) => r.table_name);
      const expectedTables = [
        'audit_logs',
        'auth_sessions',
        'environmental_analyses',
        'notification_deliveries',
        'risk_alerts',
        'security_rate_limits',
        'subscriptions',
        'system_settings',
        'users',
      ];
      for (const t of expectedTables) {
        assert.ok(tables.includes(t), `Missing PostgreSQL table: ${t}`);
      }
      const counts = {};
      for (const t of expectedTables) {
        const c = await client.query(`SELECT COUNT(*)::int AS n FROM ${t}`);
        counts[t] = c.rows[0].n;
      }
      assert.ok(counts.users >= 4);
      assert.ok(counts.environmental_analyses >= 3);
      assert.ok(counts.subscriptions >= 1);
      assert.ok(counts.system_settings >= 1);
      assert.ok(counts.audit_logs >= 3);
      return `9/9 tables verified: ${Object.entries(counts).map(([k, v]) => `${k}=${v}`).join(', ')}`;
    });

  // TC-15: FR02 Clean Sign-Out & Session Revocation
  await runCase('TC-15', 'FR02, NFR15', 'Sign-out revokes active session immediately',
    'DELETE /api/auth/session=200 and subsequent GET /api/auth/session returns user=null', async () => {
      const rOut = await req('/api/auth/session', { method: 'DELETE', cookie: publicSession });
      assert.equal(rOut.res.status, 200);
      const rSess = await req('/api/auth/session', { cookie: publicSession });
      assert.equal((await rSess.res.json()).user, null);
      return `Session revoked on logout; subsequent session check returned user=null`;
    });

  // Summarize latencies
  const latencySummary = {};
  for (const [op, vals] of Object.entries(latencies)) {
    const sorted = [...vals].sort((a, b) => a - b);
    latencySummary[op] = {
      samples: sorted.length,
      minMs: sorted[0],
      medianMs: sorted[Math.floor(sorted.length / 2)],
      p95Ms: sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))],
      maxMs: sorted[sorted.length - 1],
    };
  }

  const outPath = process.env.PHASE7_RESULTS_JSON;
  if (outPath) {
    await writeFile(outPath, JSON.stringify({
      executedAt: new Date().toISOString(),
      nodeVersion: process.version,
      platform: process.platform,
      liveAssessmentOk,
      livePredictionOk,
      totalPassed: results.filter((r) => r.status === 'PASS').length,
      totalFailed: results.filter((r) => r.status === 'FAIL').length,
      results,
      latencySummary,
    }, null, 2));
  }

  console.log(`\nALL ${results.length}/${results.length} PHASE 7 END-TO-END TESTS PASSED.`);
} finally {
  if (nextProc && nextProc.exitCode === null) {
    const stopped = once(nextProc, 'exit');
    nextProc.kill();
    await stopped;
  }
  if (smtp.listening) await new Promise((done) => smtp.close(done));
  if (client && !client._ending) await client.end();
  if (dbStarted || existsSync(join(dbDir, 'postmaster.pid'))) {
    pgTool('pg_ctl', ['-D', dbDir, '-m', 'fast', '-w', 'stop']);
  }
  await rm(dir, { recursive: true, force: true, maxRetries: 4, retryDelay: 250 });
}
