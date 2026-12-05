# Phase 6: Environmental Risk Notifications, User Roles, Database Persistence, and Access Control

**Branch**: `feature/phase-6-notifications-roles-db` (branched from Phase 5 commit `56c43ea`)  
**Scope**: FR01 (User Registration & Authentication), FR02 (Role-Based Access Control), FR03 (Administration & Configuration), FR08 (Environmental Risk Notifications with Analyst Review & Approval), Non-Functional Security/Persistence Requirements, and Chapter 3 Database/Diagram Alignment.

---

## 1. Executive Summary

Phase 6 establishes end-to-end governance, server-side RBAC enforcement, relational PostgreSQL persistence across all five logical thesis entities, and an authorized **Analyst Review & Approval workflow** before any public environmental risk notification is published or emailed:

- **Zero random alerts**: Verified zero `Math.random()` occurrences across the entire `src/` tree (alert and audit IDs use `crypto.randomUUID()`).
- **Grounded candidate generation**: Indicative alerts are created strictly from valid, non-stale assessment (`ISI-hazard-screen-v1`) or experimental prediction (`ISI-flood-predict-7d-v1`, `ISI-drought-predict-30d-v1`) outputs exceeding Admin-configured thresholds, linked relationally via `analysis_id` to `environmental_analyses` and deduplicated by `dedupe_key`.
- **Mandatory Analyst Review & Approval gate**: Candidate alerts enter PostgreSQL `risk_alerts` with `review_status = 'pending_review'`. Only authenticated `analyst` or `admin` users can approve or reject them (`pending_review → approved | rejected`). Public advisories (`GET /api/alerts?scope=public`) and scheduled email dispatches (`POST /api/notifications/send`) publish ONLY analyst-approved, fresh alerts (`approved → published`).
- **Delivery tracking, preferences & duplicate suppression**: Every email attempt is recorded in PostgreSQL `notification_deliveries` (`sent`, `failed`, `skipped_duplicate`, `skipped_ineligible`) with database-enforced `UNIQUE (dedupe_key)` (`alert_id:recipient_email:channel`), subscriber verification/hazard/severity/proximity/cadence checks, and non-fatal failure logging.
- **No warning impersonation**: All in-app and email templates clearly label advisories as *Analyst-Reviewed Indicative ISI Research Notifications* and direct users to **Meteo Rwanda** for official forecasts and competent national authorities for disaster warnings or emergency instructions.

---

## 2. User Roles & Server-Side Access Control Matrix (FR01, FR02, FR03)

Enforced on the server via `authorize(request, roles)` (`src/lib/auth/session.ts`) and centralized RBAC helpers in `src/lib/auth/permissions.ts`:

| Capability / API Endpoint | Public (`public_user`) | Analyst (`analyst`, Admin-approved) | Admin (`admin`) |
|---|---|---|---|
| Public signup (`POST /api/auth/signup`) | Allowed (`approval_status = 'approved'`) | Allowed (`approval_status = 'pending'`, requires org + Admin approval) | **Blocked (403)** — never assignable via signup |
| Login with password + OTP / Admin session | Password + 6-digit OTP | Password + 6-digit OTP (only if `approved`) | Password via `/api/auth/admin/login` |
| Map, boundaries, current & predicted point analysis (`/api/boundaries/districts`, `/api/assessments/current`, `/api/predictions`) | Allowed | Allowed | Allowed |
| Insights Dashboard & Report Preparation (`/insights`, `canViewDashboard`, `canPrepareReports`) | **Denied** | Allowed | Allowed |
| View approved/published public advisories (`GET /api/alerts`) | Allowed (`publicOnly = true` enforced on server) | Allowed (full review queue) | Allowed (full review queue) |
| Queue persistent candidate alerts (`POST /api/alerts`) | Local preview only (`created: 0`) | Allowed (`pending_review`) | Allowed (`pending_review`) |
| Review, approve, reject & publish alerts (`POST /api/alerts` `approve`/`reject`/`publish`) | **Denied (403)** | Allowed | Allowed |
| Delete recorded alerts (`POST /api/alerts` `delete`) | **Denied (403)** | **Denied (403)** | Allowed |
| Subscribe & verify own email notifications (`/api/notifications/subscribe`) | Allowed (own email enforced) | Allowed (own email enforced) | Allowed (own email enforced) |
| Manage user accounts, Analyst approvals & `public_user ↔ analyst` roles (`/api/admin/users`) | **Denied (403)** | **Denied (403)** | Allowed (cannot grant/demote `admin`) |
| Manage system thresholds & authorized data sources (`/api/admin/config`) | **Denied (403)** | **Denied (403)** | Allowed |
| View subscription stats & audit logs (`/api/admin/stats`, `GET /api/audit-logs`) | **Denied (403)** | **Denied (403)** | Allowed |

### Privilege Escalation Protections
- `validateRoleAssignment(...)` (`src/lib/auth/permissions.ts`) enforces server-side guards in both `/api/auth/signup` and `/api/admin/users`:
  - Public signup rejects `role: 'admin'` with HTTP `403` and always sets `approval_status = 'pending'` for `analyst` regardless of client payload.
  - Admin role changes (`action: 'set_role'`) can toggle non-admin users between `public_user` and `analyst` (revoking active `auth_sessions` so new permissions take effect immediately), and prohibit elevating any user to `admin` or modifying existing `admin` accounts.
  - All role, approval, configuration, and alert review actions are logged in `audit_logs`.

---

## 3. Database Architecture & Alignment with Chapter 3 Entities

**Database Engine**: PostgreSQL 17+ (`pg` connection pool in `src/lib/db/postgres.ts`). All Phase 6 schema updates are **non-destructive** (`CREATE TABLE IF NOT EXISTS` and `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`), preserving all existing data.

### 3.1 Mapping Chapter 3 Logical Entities to Physical PostgreSQL Tables

| Chapter 3 Logical Entity | Implemented PostgreSQL Table(s) | Notes & Equivalence |
|---|---|---|
| `users` | `users` (+ `auth_sessions`, `security_rate_limits`) | Exact entity match; stores accounts, hashed passwords, roles, organization, and approval status. |
| `environmental_data` | `environmental_analyses` (`analysis_type = 'assessment'`) | Persists observed NASA POWER meteorological summaries, Copernicus DEM terrain, Sentinel-2 L2A spectral context, REMA 2018 district context, `observed_from`/`observed_to`, `source_summary`, `limitations`, and full JSONB `payload`. |
| `risk_predictions` | `environmental_analyses` (`analysis_type = 'prediction'`) | Persists distinct 7-day flood and 30-day drought predictions with `analysis_type = 'prediction'`, `horizon_days`, `target_from`, `target_to`, **`target_at`**, `method`, `score`, `classification`, `contributing_factors`, `limitations`, and `payload`. |
| `alerts` | `risk_alerts` | Migrated from flat `data/alerts.json` to relational PostgreSQL; links to `environmental_analyses(id)` and `users(id)` (creator & reviewing Analyst), with `review_status` lifecycle and `UNIQUE(dedupe_key)`. |
| `notifications` | `notification_deliveries` (+ `subscriptions`) | Links each delivery attempt to `risk_alerts(id)`, `subscriptions(id)`, `approved_by`, delivery `channel`, `status`, `error_message`, and `UNIQUE(dedupe_key)`. |
| *(Operational Governance)* | `system_settings`, `audit_logs` | Stores Admin thresholds, freshness/radius settings, authorized data sources, and immutable governance audit trail. |

### 3.2 Physical Data Dictionary (Tables, Attributes, Types & Constraints)

#### Table: `users`
| Column | Data Type | Constraints | Description |
|---|---|---|---|
| `id` | `UUID` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Unique user identifier |
| `email` | `VARCHAR(255)` | `NOT NULL`, `UNIQUE (email, role)` | Normalized lowercase email |
| `name` | `VARCHAR(255)` | `NOT NULL` | Display name |
| `role` | `VARCHAR(50)` | `NOT NULL CHECK (role IN ('public_user','analyst','admin'))` | Role category |
| `password_hash` | `VARCHAR(255)` | Nullable (legacy rows) | Scrypt salted password hash |
| `organization` | `VARCHAR(255)` | Nullable | Required for Analyst signup |
| `approval_status` | `VARCHAR(50)` | `DEFAULT 'approved' CHECK (... IN ('pending','approved','rejected'))` | Admin approval state for Analysts |
| `created_at` | `TIMESTAMP` | `DEFAULT CURRENT_TIMESTAMP` | Registration timestamp |

#### Table: `environmental_analyses` (covers `environmental_data` & `risk_predictions`)
| Column | Data Type | Constraints | Description |
|---|---|---|---|
| `id` | `BIGSERIAL` | `PRIMARY KEY` | Analysis record identifier |
| `analysis_type` | `VARCHAR(20)` | `NOT NULL CHECK (... IN ('assessment','prediction'))` | Distinguishes current assessment vs future prediction |
| `hazard_type` | `VARCHAR(20)` | `NOT NULL CHECK (... IN ('flood','drought','combined'))` | Hazard workflow |
| `method` | `VARCHAR(64)` | `NOT NULL` | Model/screen version (`ISI-hazard-screen-v1`, `ISI-flood-predict-7d-v1`, `ISI-drought-predict-30d-v1`) |
| `status` | `VARCHAR(40)` | `NOT NULL` | `complete`, `partial`, `stale`, `experimental`, `unavailable` |
| `district` | `VARCHAR(120)` | Indexed with `(analysis_type, district, generated_at DESC)` | Rwanda ADM2 district |
| `lat`, `lon` | `DOUBLE PRECISION` | `NOT NULL` | WGS84 coordinates |
| `generated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT CURRENT_TIMESTAMP` | Analysis / prediction generation time |
| `observed_from`, `observed_to` | `DATE` | Nullable | Observation window (assessments) |
| `horizon_days` | `INTEGER` | Nullable | Prediction horizon (`7` flood, `30` drought) |
| `target_from`, `target_to` | `DATE` | Nullable | Future target window |
| `target_at` | `TIMESTAMPTZ` | Nullable | Target end timestamp (Chapter 3 `target_at` alignment) |
| `score` | `DOUBLE PRECISION` | Nullable | Normalized `0–1` score (`NULL` if unavailable) |
| `classification` | `VARCHAR(32)` | Nullable | `low`, `moderate`, `high`, `unavailable` |
| `source_summary` | `TEXT` | Nullable | Upstream provider summary |
| `contributing_factors` | `JSONB` | Nullable | Itemized predictors & contextual indicators |
| `limitations` | `JSONB` | Nullable | Explicit methodological limitations |
| `created_by` | `UUID` | `REFERENCES users(id) ON DELETE SET NULL` | Initiating authenticated user |
| `payload` | `JSONB` | `NOT NULL` | Complete structured assessment or prediction object |

#### Table: `risk_alerts` (`alerts`)
| Column | Data Type | Constraints | Description |
|---|---|---|---|
| `id` | `VARCHAR(100)` | `PRIMARY KEY` | UUID-based alert identifier (`alert_<uuid>`) |
| `analysis_id` | `BIGINT` | `REFERENCES environmental_analyses(id) ON DELETE SET NULL` | Originating assessment or prediction record |
| `analysis_type` | `VARCHAR(20)` | `NOT NULL CHECK (... IN ('assessment','prediction'))` | Origin type |
| `hazard_type` | `VARCHAR(20)` | `NOT NULL CHECK (... IN ('flood','drought'))` | Hazard type |
| `severity` | `VARCHAR(20)` | `NOT NULL CHECK (... IN ('warning','critical'))` | Threshold severity |
| `score`, `threshold` | `INTEGER` | `NOT NULL CHECK (0..100)` | Indicator score and applied threshold |
| `method`, `horizon_days`, `target_from`, `target_to`, `target_at`, `data_freshness_as_of` | `VARCHAR/INT/DATE/TIMESTAMPTZ` | Nullable | Analytical provenance & freshness tracking |
| `district`, `lat`, `lon`, `location_label` | `VARCHAR/DOUBLE PRECISION` | `lat/lon NOT NULL` | Spatial target |
| `message`, `source_summary`, `contributing_factors`, `limitations` | `TEXT/JSONB` | `message NOT NULL` | Indicative advisory content & caveats |
| `review_status` | `VARCHAR(24)` | `NOT NULL DEFAULT 'pending_review' CHECK (... IN ('pending_review','approved','rejected','published'))` | Analyst review & publication state |
| `created_by`, `created_by_email` | `UUID / VARCHAR(255)` | `REFERENCES users(id) ON DELETE SET NULL` | Creator attribution |
| `reviewed_by`, `reviewed_by_email`, `reviewed_at`, `review_notes` | `UUID / VARCHAR / TIMESTAMPTZ / TEXT` | `REFERENCES users(id) ON DELETE SET NULL` | Authorized Analyst approval/rejection audit |
| `published_at` | `TIMESTAMPTZ` | Nullable | Public publication timestamp |
| `acknowledged`, `acknowledged_by`, `acknowledged_at` | `BOOLEAN / VARCHAR / TIMESTAMPTZ` | `DEFAULT FALSE` | Operational acknowledgement |
| `dedupe_key` | `VARCHAR(160)` | `UNIQUE` | Prevents duplicate candidate alerts per region/hazard/window |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT CURRENT_TIMESTAMP` | Creation timestamp |

#### Table: `notification_deliveries` (`notifications`) & `subscriptions`
- `subscriptions`: `id` (`PK`), `user_id` (`FK -> users`), `email` (`UNIQUE`), `lat`, `lon`, `location`, `district`, `channel` (`'email'`), `preferences` (`JSONB`), `is_active`, `created_at`, `last_notified`, `verified_at`, `unsubscribe_token` (`UNIQUE`).
- `notification_deliveries`: `id` (`BIGSERIAL PK`), `alert_id` (`NOT NULL FK -> risk_alerts ON DELETE CASCADE`), `subscription_id` (`FK -> subscriptions ON DELETE SET NULL`), `recipient_email` (`NOT NULL`), `channel` (`'email' | 'in_app'`), `status` (`'pending' | 'sent' | 'failed' | 'skipped_duplicate' | 'skipped_ineligible'`), `dedupe_key` (`VARCHAR(200) NOT NULL UNIQUE`), `approved_by` (`FK -> users ON DELETE SET NULL`), `error_message` (`TEXT`), `attempted_at` (`TIMESTAMPTZ`), `delivered_at` (`TIMESTAMPTZ`).

#### Supporting Tables: `auth_sessions`, `security_rate_limits`, `system_settings`, `audit_logs`
- `system_settings`: `setting_key` (`PK`), `value` (`JSONB`), `updated_by` (`FK -> users`), `updated_by_email`, `updated_at`.
- `audit_logs`: `id` (`BIGSERIAL PK`), `action` (`TEXT NOT NULL`), `data` (`JSONB NOT NULL`).

### 3.3 Relationships Summary (for Thesis ERD & Class Diagram)
- `users (1) ──< (0..*) auth_sessions`
- `users (1) ──< (0..*) environmental_analyses` (`created_by`)
- `users (1) ──< (0..*) risk_alerts` (`created_by`, `reviewed_by`)
- `environmental_analyses (1) ──< (0..*) risk_alerts` (`analysis_id`)
- `risk_alerts (1) ──< (0..*) notification_deliveries` (`alert_id`)
- `subscriptions (1) ──< (0..*) notification_deliveries` (`subscription_id`)
- `users (1) ──< (0..*) subscriptions` (`user_id`)
- `users (1) ──< (0..*) system_settings` (`updated_by`)

---

## 4. Verification Evidence

All checks run after final edits on `feature/phase-6-notifications-roles-db`:

| Check | Command | Result |
|---|---|---|
| TypeScript | `npx tsc --noEmit --incremental false` | **Passed** (0 errors) |
| ESLint | `npm run lint` | **Passed** (0 errors, 0 warnings) |
| Phase 6 Security, RBAC, Notification & Schema Suite | `node --test tests/phase6-notifications-roles-db.mjs` | **4/4 passed** |
| Phase 5 GIS, Dashboard & Reporting Suite | `node --test tests/phase5-gis-dashboards-reporting.mjs` | **5/5 passed** |
| Phase 4 Predictive Risk Suite | `node --test tests/phase4-predictive-analysis.mjs` | **6/6 passed** |
| Phase 3 Environmental Assessment Suite | `node --test tests/phase3-environmental-assessment.mjs` | **14/14 passed** |
| Phase 2 Apps Script Adapter Test | `node tests/phase2-apps-script.mjs` | **Passed** |
| Production Next.js Build | `npm run build` (loopback `DATABASE_URL`) | **Passed** (41/41 routes including `/api/admin/config`) |

---

## 5. Thesis Update Guide (`REMAISIThesisUpdated.docx`)

1. **Chapter 3 Database Schema & ERD**: Update the logical 5-entity diagram to show the concrete PostgreSQL implementation where `environmental_analyses` unifies `environmental_data` (`analysis_type = 'assessment'`) and `risk_predictions` (`analysis_type = 'prediction'`, with `target_at`, `target_from`, `target_to`, `horizon_days`), connected via foreign keys to `risk_alerts` (`alerts`), `notification_deliveries` (`notifications`), `subscriptions`, `users`, `system_settings`, and `audit_logs`.
2. **Chapter 3 Data Dictionary**: Use Section 3.2 above verbatim for column names, PostgreSQL data types, `CHECK` constraints, `UNIQUE` deduplication constraints, and `FOREIGN KEY` behaviors.
3. **Chapter 3 Sequence & Activity Diagrams (Notification Publication Flow)**: Reflect the exact implemented sequence:
   - `Assessment/Prediction API` → persists `environmental_analyses` → `Alert Engine` checks validity, freshness, and Admin thresholds → inserts deduplicated `risk_alerts (pending_review)`.
   - `Authorized Analyst/Admin` reviews in Insights (`Reviews` tab) or Admin dashboard → `POST /api/alerts (approve | reject)` updates `risk_alerts` + logs `audit_logs`.
   - `Analyst/Admin (publish)` or `Scheduled Cron (POST /api/notifications/send)` verifies `review_status = 'approved'` and freshness → evaluates subscriber verification, hazard/severity preferences, spatial radius, cadence, and `dedupe_key` → dispatches email with non-official-warning disclaimer → records `sent`/`failed` in `notification_deliveries` → marks alert `published`.
4. **Chapter 3 Class / Component Diagram & RBAC Table**: Update role capabilities using Section 2 so `Public`, `Analyst` (Admin-approved), and `Admin` permissions match server-enforced rules in `src/lib/auth/permissions.ts` and API routes.
