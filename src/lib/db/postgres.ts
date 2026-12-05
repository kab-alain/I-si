import { Pool, PoolConfig } from 'pg';
import { parse } from 'pg-connection-string';

function getDatabaseUrl(): string {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    throw new Error(
      'DATABASE_URL is not set. Add it to .env.local, e.g. postgresql://postgres@localhost:5432/isi_climate'
    );
  }
  return url;
}

function createPool(): Pool {
  const connectionString = getDatabaseUrl();
  const parsed = parse(connectionString);

  const config: PoolConfig = {
    user: parsed.user || 'postgres',
    host: parsed.host || 'localhost',
    port: parseInt(String(parsed.port), 10) || 5432,
    database: parsed.database || 'isi_climate',
    // Explicit empty string for no-password local Postgres (node-pg requires string type)
    password: parsed.password ?? process.env.PGPASSWORD ?? '',
    ssl:
      ['localhost', '127.0.0.1', '::1'].includes(parsed.host || '')
        ? false
        : { rejectUnauthorized: true, ca: process.env.PG_CA_CERT?.replace(/\\n/g, '\n') },
  };

  return new Pool(config);
}

let pool: Pool;

if (process.env.NODE_ENV === 'production') {
  pool = createPool();
} else {
  if (!(global as any).pgPool) {
    (global as any).pgPool = createPool();
  }
  pool = (global as any).pgPool;
}

let dbInitialized = false;

export async function initDb() {
  if (dbInitialized) return;

  console.log('[Postgres] Initializing database schema...');
  try {
    // Ensure target database exists (connect to postgres db first if needed)
    try {
      await pool.query('SELECT 1');
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      if (message.includes('database') && message.includes('does not exist')) {
        const parsed = parse(getDatabaseUrl());
        if (!['localhost', '127.0.0.1', '::1'].includes(parsed.host ?? '')) throw err;
        const adminPool = new Pool({
          user: parsed.user || 'postgres',
          host: parsed.host || 'localhost',
          port: parseInt(String(parsed.port), 10) || 5432,
          database: 'postgres',
          password: parsed.password ?? process.env.PGPASSWORD ?? '',
          ssl: false,
        });
        try {
          const name = (parsed.database || 'isi_climate').replaceAll('"', '""');
          await adminPool.query('CREATE DATABASE "' + name + '"');
        } finally {
          await adminPool.end();
        }
      } else {
        throw err;
      }
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT pg_advisory_xact_lock(57624133)');
      await client.query(`
        CREATE TABLE IF NOT EXISTS users (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          email VARCHAR(255) NOT NULL,
          name VARCHAR(255) NOT NULL,
          role VARCHAR(50) NOT NULL,
          password_hash VARCHAR(255),
          organization VARCHAR(255),
          approval_status VARCHAR(50) DEFAULT 'approved',
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          CONSTRAINT unique_email_role UNIQUE (email, role)
        );
      `);

      await client.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash VARCHAR(255);`);
      await client.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS organization VARCHAR(255);`);
      await client.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS approval_status VARCHAR(50) DEFAULT 'approved';`);

      await client.query(`
        CREATE TABLE IF NOT EXISTS subscriptions (
          id VARCHAR(255) PRIMARY KEY,
          email VARCHAR(255) NOT NULL UNIQUE,
          lat DOUBLE PRECISION NOT NULL,
          lon DOUBLE PRECISION NOT NULL,
          location VARCHAR(255),
          preferences JSONB NOT NULL,
          is_active BOOLEAN DEFAULT false,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          last_notified TIMESTAMP,
          verified_at TIMESTAMP,
          unsubscribe_token VARCHAR(255) NOT NULL UNIQUE
        );
      `);

      await client.query(`
        CREATE TABLE IF NOT EXISTS auth_sessions (
          token_hash TEXT PRIMARY KEY,
          user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          role VARCHAR(50) NOT NULL,
          otp_hash TEXT,
          attempts INTEGER NOT NULL DEFAULT 0,
          expires_at TIMESTAMPTZ NOT NULL
        );
        CREATE TABLE IF NOT EXISTS security_rate_limits (
          bucket TEXT PRIMARY KEY,
          hits INTEGER NOT NULL,
          expires_at TIMESTAMPTZ NOT NULL
        );
        CREATE TABLE IF NOT EXISTS audit_logs (
          id BIGSERIAL PRIMARY KEY,
          action TEXT NOT NULL,
          data JSONB NOT NULL
        );
        CREATE TABLE IF NOT EXISTS environmental_analyses (
          id BIGSERIAL PRIMARY KEY,
          analysis_type VARCHAR(20) NOT NULL CHECK (analysis_type IN ('assessment', 'prediction')),
          hazard_type VARCHAR(20) NOT NULL CHECK (hazard_type IN ('flood', 'drought', 'combined')),
          method VARCHAR(64) NOT NULL,
          status VARCHAR(40) NOT NULL,
          district VARCHAR(120),
          lat DOUBLE PRECISION NOT NULL,
          lon DOUBLE PRECISION NOT NULL,
          generated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
          observed_from DATE,
          observed_to DATE,
          horizon_days INTEGER,
          target_from DATE,
          target_to DATE,
          score DOUBLE PRECISION,
          classification VARCHAR(32),
          payload JSONB NOT NULL
        );
      `);
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
    dbInitialized = true;
    console.log('[Postgres] Database schema initialized successfully');
  } catch (error) {
    console.error('[Postgres] Database initialization failed');
    throw error;
  }
}

export async function query(text: string, params?: unknown[]) {
  if (!dbInitialized) {
    await initDb();
  }
  const start = Date.now();
  const res = await pool.query(text, params);
  const duration = Date.now() - start;
  console.log('[Postgres Query] Executed query:', { text, duration, rows: res.rowCount });
  return res;
}

export { pool };
