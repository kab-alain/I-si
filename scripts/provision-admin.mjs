// Run locally as the database owner. Supply a new password through standard input.
import { readFileSync } from 'node:fs';
import { Client } from 'pg';
import { hashPassword, validatePassword } from '../src/lib/auth/password.ts';

const email = process.argv[2]?.trim().toLowerCase();
let client;
try {
  if (!email || email.length > 255 || !/^[^<>\s@]+@[^<>\s@]+\.[^<>\s@]+$/.test(email)) throw new Error();
  if (process.stdin.isTTY) throw new Error();
  const password = readFileSync(0, 'utf8').replace(/\r?\n$/, '');
  if (validatePassword(password) || password.length > 1024 || /[\r\n]/.test(password)) throw new Error();
  const url = new URL(process.env.DATABASE_URL);
  if (!['postgres:', 'postgresql:'].includes(url.protocol)) throw new Error();
  client = new Client({host:url.hostname, port:Number(url.port || 5432), database:decodeURIComponent(url.pathname.slice(1)),
    user:decodeURIComponent(url.username), password:decodeURIComponent(url.password),
    ssl:['127.0.0.1','localhost','[::1]'].includes(url.hostname) ? false : {rejectUnauthorized:true, ca:process.env.PG_CA_CERT?.replace(/\\n/g,'\n')}});
  await client.connect();
  const result = await client.query(
    "INSERT INTO users (email,name,role,password_hash,approval_status) VALUES ($1,'ISI administrator','admin',$2,'approved') ON CONFLICT (email,role) DO NOTHING",
    [email, await hashPassword(password)]
  );
  console.log(result.rowCount ? 'Administrator provisioned.' : 'Administrator account already exists.');
} catch {
  console.error('Provisioning failed. Check the account address, password input, database connection and initialized schema.');
  process.exitCode = 1;
} finally {
  if (client) await client.end();
}
