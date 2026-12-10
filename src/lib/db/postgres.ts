import { Pool, PoolConfig } from 'pg';
import { parse } from 'pg-connection-string';
import { hashPassword } from '../auth/password';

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
  if (!(global as { pgPool?: Pool }).pgPool) {
    (global as { pgPool?: Pool }).pgPool = createPool();
  }
  pool = (global as { pgPool?: Pool }).pgPool!;
}

let dbInitialized = false;

export async function initDb() {
  if (dbInitialized) return;

  console.log('[Postgres] Initializing database schema...');
  try {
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

    // TEMPORARY TESTING ADMIN: remove this and delete the row from `users` after testing.
    const tempTestAdminHash = await hashPassword('admin1234');

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT pg_advisory_xact_lock(57624133)');

      // 1. Users (logical entity: users)
      await client.query(`
        CREATE TABLE IF NOT EXISTS users (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          email VARCHAR(255) NOT NULL,
          name VARCHAR(255) NOT NULL,
          role VARCHAR(50) NOT NULL CHECK (role IN ('public_user', 'analyst', 'admin')),
          password_hash VARCHAR(255),
          organization VARCHAR(255),
          approval_status VARCHAR(50) DEFAULT 'approved' CHECK (approval_status IN ('pending', 'approved', 'rejected')),
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          CONSTRAINT unique_email_role UNIQUE (email, role)
        );
      `);
      await client.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash VARCHAR(255);`);
      await client.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS organization VARCHAR(255);`);
      await client.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS approval_status VARCHAR(50) DEFAULT 'approved';`);

      // TEMPORARY TESTING ADMIN: keeps admin@isi.rw / admin1234 alive during testing (remove after testing).
      await client.query(
        `INSERT INTO users (email, name, role, password_hash, approval_status)
         VALUES ($1, $2, 'admin', $3, 'approved')
         ON CONFLICT (email, role) DO UPDATE
         SET password_hash = EXCLUDED.password_hash,
             approval_status = 'approved'`,
        ['admin@isi.rw', 'System Administrator', tempTestAdminHash]
      );

      // 2. Notification Subscriptions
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
      await client.query(`ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(id) ON DELETE SET NULL;`);
      await client.query(`ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS district VARCHAR(120);`);
      await client.query(`ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS channel VARCHAR(24) DEFAULT 'email';`);

      // 3. Security Sessions, Rate Limits & Audit Logs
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
      `);

      // 4. Environmental Analyses (covers logical entities: environmental_data & risk_predictions)
      await client.query(`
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
          target_at TIMESTAMPTZ,
          score DOUBLE PRECISION,
          classification VARCHAR(32),
          source_summary TEXT,
          contributing_factors JSONB,
          limitations JSONB,
          created_by UUID REFERENCES users(id) ON DELETE SET NULL,
          payload JSONB NOT NULL
        );
      `);
      await client.query(`ALTER TABLE environmental_analyses ADD COLUMN IF NOT EXISTS target_at TIMESTAMPTZ;`);
      await client.query(`ALTER TABLE environmental_analyses ADD COLUMN IF NOT EXISTS source_summary TEXT;`);
      await client.query(`ALTER TABLE environmental_analyses ADD COLUMN IF NOT EXISTS contributing_factors JSONB;`);
      await client.query(`ALTER TABLE environmental_analyses ADD COLUMN IF NOT EXISTS limitations JSONB;`);
      await client.query(`ALTER TABLE environmental_analyses ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES users(id) ON DELETE SET NULL;`);
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_env_analyses_type_district
          ON environmental_analyses (analysis_type, district, generated_at DESC);
      `);

      // 5. Risk Alerts with Analyst Review & Approval Lifecycle (logical entity: alerts)
      await client.query(`
        CREATE TABLE IF NOT EXISTS risk_alerts (
          id VARCHAR(100) PRIMARY KEY,
          analysis_id BIGINT REFERENCES environmental_analyses(id) ON DELETE SET NULL,
          analysis_type VARCHAR(20) NOT NULL CHECK (analysis_type IN ('assessment', 'prediction')),
          hazard_type VARCHAR(20) NOT NULL CHECK (hazard_type IN ('flood', 'drought')),
          severity VARCHAR(20) NOT NULL CHECK (severity IN ('warning', 'critical')),
          score INTEGER NOT NULL CHECK (score >= 0 AND score <= 100),
          threshold INTEGER NOT NULL CHECK (threshold >= 0 AND threshold <= 100),
          method VARCHAR(64),
          horizon_days INTEGER,
          target_from DATE,
          target_to DATE,
          target_at TIMESTAMPTZ,
          data_freshness_as_of DATE,
          district VARCHAR(120),
          lat DOUBLE PRECISION NOT NULL,
          lon DOUBLE PRECISION NOT NULL,
          location_label VARCHAR(160),
          message TEXT NOT NULL,
          source_summary TEXT,
          contributing_factors JSONB,
          limitations JSONB,
          review_status VARCHAR(24) NOT NULL DEFAULT 'pending_review'
            CHECK (review_status IN ('pending_review', 'approved', 'rejected', 'published')),
          created_by UUID REFERENCES users(id) ON DELETE SET NULL,
          created_by_email VARCHAR(255),
          reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL,
          reviewed_by_email VARCHAR(255),
          reviewed_at TIMESTAMPTZ,
          review_notes TEXT,
          published_at TIMESTAMPTZ,
          acknowledged BOOLEAN NOT NULL DEFAULT FALSE,
          acknowledged_by VARCHAR(255),
          acknowledged_at TIMESTAMPTZ,
          dedupe_key VARCHAR(160) UNIQUE,
          created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
        CREATE INDEX IF NOT EXISTS idx_risk_alerts_review_status
          ON risk_alerts (review_status, created_at DESC);
      `);

      // 6. Notification Deliveries (logical entity: notifications)
      await client.query(`
        CREATE TABLE IF NOT EXISTS notification_deliveries (
          id BIGSERIAL PRIMARY KEY,
          alert_id VARCHAR(100) NOT NULL REFERENCES risk_alerts(id) ON DELETE CASCADE,
          subscription_id VARCHAR(255) REFERENCES subscriptions(id) ON DELETE SET NULL,
          recipient_email VARCHAR(255) NOT NULL,
          channel VARCHAR(24) NOT NULL DEFAULT 'email' CHECK (channel IN ('email', 'in_app')),
          status VARCHAR(24) NOT NULL
            CHECK (status IN ('pending', 'sent', 'failed', 'skipped_duplicate', 'skipped_ineligible')),
          dedupe_key VARCHAR(200) NOT NULL UNIQUE,
          approved_by UUID REFERENCES users(id) ON DELETE SET NULL,
          error_message TEXT,
          attempted_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
          delivered_at TIMESTAMPTZ
        );
        CREATE INDEX IF NOT EXISTS idx_notif_deliveries_alert_status
          ON notification_deliveries (alert_id, status);
      `);

      // 7. Admin System Configuration & Authorized Data-Source Settings
      await client.query(`
        CREATE TABLE IF NOT EXISTS system_settings (
          setting_key VARCHAR(80) PRIMARY KEY,
          value JSONB NOT NULL,
          updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
          updated_by_email VARCHAR(255),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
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
