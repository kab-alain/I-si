// Run after npm run build. Requires PostgreSQL binaries on PATH or PG_BIN.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import pg from 'pg';

const local = '127.0.0.1';
const dir = await mkdtemp(join(tmpdir(), 'isi-phase2-'));
const dbDir = join(dir, 'postgres');
const password = randomBytes(32).toString('hex');
const email = 'tester@example.invalid';
const publicUser = { name: 'Phase two fixture', email, password, role: 'public_user' };
let message = '';
let passed = 0;
let next, client, dbStarted = false;
const smtp = createServer(socket => {
  socket.setEncoding('utf8');
  socket.write('220 localhost fixture\r\n');
  let buffer = '', inData = false;
  socket.on('error', () => {});
  socket.on('data', chunk => {
    buffer += chunk;
    let end;
    while ((end = buffer.indexOf('\r\n')) >= 0) {
      const line = buffer.slice(0, end);
      buffer = buffer.slice(end + 2);
      if (inData && line !== '.') { message += line + '\n'; continue; }
      if (inData) { inData = false; socket.write('250 accepted\r\n'); }
      else if (line.startsWith('EHLO')) socket.write('250-localhost\r\n250 AUTH PLAIN\r\n');
      else if (line.startsWith('AUTH')) socket.write('235 authenticated\r\n');
      else if (line === 'DATA') { inData = true; message = ''; socket.write('354 send message\r\n'); }
      else if (line === 'QUIT') socket.end('221 bye\r\n');
      else socket.write('250 OK\r\n');
    }
  });
});
async function port(server, close = false) {
  server.listen(0, local);
  await once(server, 'listening');
  const value = server.address().port;
  if (close) await new Promise(done => server.close(done));
  return value;
}
function pgTool(name, args) {
  const bin = process.env.PG_BIN ? join(process.env.PG_BIN, name) : name;
  try {
    execFileSync(bin, args, { windowsHide: true, stdio: 'ignore', timeout: 90000 });
  } catch (err) { throw new Error(name + ' failed (' + (err.code || err.status) + ')'); }
}
const appPort = await port(createServer(), true);
const dbPort = await port(createServer(), true);
const base = 'http://' + local + ':' + appPort;
async function request(path, method = 'GET', body, cookie, origin) {
  return fetch(base + path, { method, signal: AbortSignal.timeout(10000),
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { cookie } : {}), ...(origin ? { origin } : {}) },
    body: body ? JSON.stringify(body) : undefined });
}
async function check(label, promise, expected) {
  const response = await promise;
  assert.equal(response.status, expected, label + ' (HTTP ' + response.status + ')');
  console.log('PASS', ++passed, label);
  return response;
}
function getCookie(response, name) {
  const field = response.headers.getSetCookie().find(v => v.startsWith(name + '='));
  assert.ok(field && /HttpOnly/i.test(field) && /SameSite=lax/i.test(field) && /Secure/i.test(field), 'protected cookie attributes');
  return field.split(';')[0];
}
try {
  const pwFile = join(dir,'initial-password');
  await writeFile(pwFile,password + '\n',{mode:0o600});
  pgTool('initdb', ['-D', dbDir, '-U', 'isi_fixture', '-A', 'scram-sha-256', '--pwfile=' + pwFile, '--locale=C', '--encoding=UTF8']);
  await rm(pwFile);
  console.log('Initialized disposable PostgreSQL cluster');
  pgTool('pg_ctl', ['-D', dbDir, '-l', join(dir, 'server.log'), '-o', '-h 127.0.0.1 -p ' + dbPort, '-w','start']);
  dbStarted = true;
  console.log('Started loopback database');
  const pgConfig = {host:local, port:dbPort, user:'isi_fixture', password};
  client = new pg.Client({...pgConfig, database:'postgres'});
  await client.connect();
  await client.query('CREATE DATABASE isi_phase2_test');
  await client.end();
  client = new pg.Client({...pgConfig, database:'isi_phase2_test'});
  await client.connect();
  const mailPort = await port(smtp);
  const env = {};
  for (const key of ['PATH','Path','SystemRoot','WINDIR','TMP','TEMP','HOME','USERPROFILE','COMSPEC','PATHEXT','LOCALAPPDATA','APPDATA']) {
    if (process.env[key]) env[key] = process.env[key];
  }
  Object.assign(env, {NODE_ENV:'production', NEXT_TELEMETRY_DISABLED:'1', NEXT_PUBLIC_APP_URL:base,
    DATABASE_URL:'postgresql://isi_fixture:' + password + '@' + local + ':' + dbPort + '/isi_phase2_test',
    EMAIL_USER:email, EMAIL_APP_PASSWORD:password, SMTP_HOST:local, SMTP_PORT:String(mailPort), SMTP_SECURE:'false',
    SENTINEL_CLIENT_SECRET:'', SENTINEL_CLIENT_ID:'', OPENTOPOGRAPHY_API_KEY:'', CRON_SECRET:'', GOOGLE_SHEETS_SCRIPT_URL:''});
  next = spawn(process.execPath, [resolve('node_modules/next/dist/bin/next'),'start','-H',local,'-p',String(appPort)], {env, stdio:'ignore', windowsHide:true});
  for (let i=0; i<100; i++) {
    if (next.exitCode !== null) throw new Error('Next exited during startup');
    try { if ((await request('/api/auth/session')).ok) break; } catch { /* Wait for the local server. */ }
    await delay(200);
  }
  const home = await check('public landing page', request('/'), 200);
  assert.ok((await home.text()).includes('Climate Risk Prediction and Visualization Platform'));
  const refs = await check('institutional references page', request('/references'), 200);
  assert.ok((await refs.text()).includes('REMA'));
  for (const [path,method] of [['admin/users','GET'],['admin/stats','GET'],['audit-logs','GET'],['alerts','GET'],['chat','POST'],['notifications/subscribe','POST'],['proxy/sentinel-hub','POST'],['proxy/terrain','POST'],['proxy/nasa-power','GET'],['proxy/chirps','GET'],['proxy/elevation','POST']]) {
    await check('anonymous access denied ' + path, request('/api/'+path,method),401);
  }
  await check('scheduler fails closed', request('/api/notifications/send','POST'),401);
  await check('admin self-registration denied', request('/api/auth/signup','POST',{...publicUser,role:'admin'}),403);
  await check('public registration', request('/api/auth/signup','POST',publicUser),201);
  const analyst = {...publicUser, role:'analyst',organization:'Test organization'};
  const registered = await check('analyst registration', request('/api/auth/signup','POST',analyst),201);
  const analystId = (await registered.json()).user.id;
  await check('pending analyst blocked', request('/api/auth/login','POST',analyst),403);
  await check('incorrect password denied', request('/api/auth/login','POST',{...publicUser,password:'invalid'}),401);
  await check('password required for OTP resend', request('/api/auth/otp/send','POST',{email,role:'public_user'}),400);
  const login = await check('password starts email challenge', request('/api/auth/login','POST',publicUser),200);
  const challenge = getCookie(login,'isi_login_challenge');
  const code = message.match(/Subject: (\d{6}) is your verification code/i)?.[1];
  assert.ok(code, 'verification email received over loopback SMTP');
  const verify = {email,role:'public_user',otp:code};
  await check('OTP requires its browser challenge',request('/api/auth/otp/verify','POST',verify),401);
  const verified = await check('verification opens approved public session',request('/api/auth/otp/verify','POST',verify,challenge),200);
  const session = getCookie(verified,'isi_session');
  await check('consumed challenge cannot be reused',request('/api/auth/otp/verify','POST',verify,challenge),401);
  await check('public user cannot read admin users',request('/api/admin/users','GET',undefined,session),403);
  await check('subscription restricted to signed-in address', request('/api/notifications/subscribe','POST',{email:'other@example.invalid'},session),403);
  await check('cross-origin mutation denied', request('/api/auth/session','DELETE',undefined,session,'https://example.invalid'),403);
  await check('invalid imagery selection denied',request('/api/proxy/sentinel-hub','POST',{product:'unknown'},session),400);
  await check('satellite unavailable without server credentials',request('/api/proxy/sentinel-hub','POST',{product:'ndvi',bbox:[30,-2,30.05,-1.95]},session),503);
  await check('terrain unavailable without server credential',request('/api/proxy/terrain','POST',{demType:'SRTMGL3',bbox:[30,-2,30.05,-1.95]},session),503);
  execFileSync(process.execPath,['scripts/provision-admin.mjs',email], {env,input:password + '\n',stdio:['pipe','ignore','ignore'],windowsHide:true});
  const admin = await check('provisioned administrator login',request('/api/auth/admin/login','POST',{email,password}),200);
  const adminSession = getCookie(admin,'isi_session');
  await check('administrator reads users',request('/api/admin/users','GET',undefined,adminSession),200);
  await check('administrator reads audit events',request('/api/audit-logs','GET',undefined,adminSession),200);
  await check('administrator approves analyst',request('/api/admin/users','PATCH',{userId:analystId,action:'approve'},adminSession),200);
  await check('approved analyst starts verification',request('/api/auth/login','POST',analyst),200);
  await check('sign out',request('/api/auth/session','DELETE',undefined,session),200);
  const signedOut = await check('revoked session is anonymous',request('/api/auth/session','GET',undefined,session),200);
  assert.equal((await signedOut.json()).user,null);
  console.log(passed + ' HTTP expectations passed; body, cookie and mail assertions passed.');
} finally {
  if (next && next.exitCode === null) { const stopped = once(next,'exit'); next.kill(); await stopped; }
  if (smtp.listening) await new Promise(resolve => smtp.close(resolve));
  if (client && !client._ending) await client.end();
  if (dbStarted || existsSync(join(dbDir,'postmaster.pid'))) pgTool('pg_ctl',['-D',dbDir,'-m','fast','-w','stop']);
  await rm(dir,{recursive:true,force:true,maxRetries:4,retryDelay:250});
}
