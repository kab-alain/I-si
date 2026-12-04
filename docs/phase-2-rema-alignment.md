# Phase 2 implementation report

**Climate Risk Prediction and Visualization Platform (ISI App)**
Rwanda Environment Management Authority (REMA) case study · 4 December 2026

Local branch `feature/rema-alignment` · Phase 1 baseline `08198ddb3d10cc37e0543dbbdb80a4dbfad430be`

## Institutional and analytical changes

The landing page, Insights, map popup, AI assistant, Community, subscriptions and references now describe the platform as a research and environmental decision-support application. REMA supplies the institutional case for environmental monitoring, vulnerability research and adaptation planning. The references page links REMA’s mandate and its 2018 vulnerability assessment. That publication supplies historical context. The application’s experimental hazard models belong to the ISI project. Official meteorological information and disaster guidance are attributed to the competent institutions.

Monitoring describes environmental inputs. Assessment interprets available present-condition indicators. Prediction estimates future conditions for a stated horizon. The map retains its experimental 30-day view, identifies illustrative estimates and flags constructed histories. The report exporter presents current flood and drought indicators and explicitly marks a separate future prediction as unavailable when the report has none. The public notification controls remain available. The random notification timer and unsupported indicator displays in selected views were removed.

**Scientific limitation.** Random and fixed fallback values still exist in the underlying satellite, terrain, map and analytical paths. Existing outputs lack validated predictive skill, and some components still produce plausible scores from incomplete inputs. This phase establishes institutional scope and presentation. It supplies no new field observations, model probabilities, accuracy metrics or scientifically validated horizons. Later scientific work must preserve the distinction between current hazard, exposure, dated vulnerability and future prediction.

## Requirement traceability

| Thesis requirement | Source and change | Phase 2 evidence and remaining work |
|---|---|---|
| FR01–FR03, NFR15 | `src/lib/auth/login.ts`, `session.ts`, `src/app/api/auth/`, `src/app/api/admin/`, `src/lib/store/auth-store.ts` | Database-backed accounts, pending Analyst approval, password-bound email challenge, revocable server session and role checks. Full lifecycle and broader permission testing belong to Phase 6. |
| FR04, NFR14, NFR16 | `src/app/api/proxy/`, `src/lib/server/`, `src/lib/api/sentinel-hub.ts`, `opentopography.ts` | Server-only credential use, fixed provider hosts, bounded requests and private imagery responses. Local tests cover access, invalid selections and missing credentials. Scientific inputs, coverage and live-provider success require separate verification. |
| FR05–FR07, FR10, NFR19–NFR20 | `src/components/ClimateRiskPopup.tsx`, map and Insights route components, `src/lib/recommendations/risk-recommendations.ts` | Current assessment and experimental future indicators are presented separately. No recalibration or evaluation of either hazard model in this phase. |
| FR08, NFR15 | `src/app/api/alerts/`, `src/app/api/notifications/`, `src/lib/email/`, `google-apps-script/Code.gs` | Sessions bind recipients to their account, privileged access is checked, mail job requires its server credential. Existing job still lacks the proposed Analyst approval and analytical provenance workflow. |
| FR09–FR10, NFR13, NFR18, NFR20 | `src/lib/reports/export-report.ts`, `src/lib/ai/config.ts`, `src/lib/context/prompt-builder.ts`, references and dashboard pages | Revised reporting and prompt scope, escaped report text and CSV fields, dated REMA reference. LLM compliance, tool grounding and export contents across all data paths need Phase 5 testing. |

Questionnaire Q1–Q6 informed the distinction between environmental sources, monitoring and assessment. Q7–Q10 informed how the map, future analysis, notification and reporting features are described. The field responses establish the research context. They do not validate scoring methods or establish that REMA operates ISI.

## Authentication, data and provider boundaries

- `passwordLogin` checks approved database credentials. Public and Analyst users receive a five-minute email challenge after a correct password. `consumeChallenge` allows up to five guesses, binds the challenge to the browser and role, and permits one successful redemption. Failed email delivery returns an unavailable response. Administrator login uses a provisioned, approved database row.
- `startSession`, `currentUser`, `authorize` and `endSession` issue, resolve, enforce and revoke eight-hour sessions. Production cookies use Secure, HttpOnly and SameSite=Lax. Only hashed handles are persisted. Approval and role are checked against the current user row. Admin management and audit reads require Admin. A signed-in Public account can evaluate a personal indicator. Analyst or Admin can record indicative alerts in the existing file-backed alert store. Admin can acknowledge or delete records. Public notification approval remains proposed.
- `providerAccess` applies session and per-account request limits. Sentinel accepts one of five fixed products, a bounded Rwanda-area rectangle and at most 31 days. It returns PNG content. The server performs OAuth and owns the processing scripts. Direct WMTS layer identifiers remain browser-visible. Terrain uses a bounded region and allowed DEM type. POWER, CHIRPS and elevation proxies restrict the upstream request shape. These proxy controls apply to their specific routes. Some legacy clients call public data sources directly.
- `callScript` sends authenticated JSON POST operations. The Apps Script implements `doPost` and rejects reads via `doGet`. With no script URL, the subscription adapter uses PostgreSQL. Local JSON alert persistence and client-side caches still have the Phase 1 durability limitations.
- `initDb` initializes PostgreSQL inside a transaction with an advisory lock. New installations use the structures below. Previously created legacy OTP tables and user data stay in place. Authentication no longer writes plaintext OTP rows. Remote PostgreSQL connections validate the server certificate.

| PostgreSQL relation | Phase 2 attributes and constraints |
|---|---|
| `auth_sessions` | `token_hash TEXT PRIMARY KEY`, `user_id UUID REFERENCES users(id) ON DELETE CASCADE`, required role, optional `otp_hash TEXT`, required integer attempt count default 0, required timestamp with time zone expiry. Stores both challenges and sessions. |
| `security_rate_limits` | Hashed `bucket TEXT PRIMARY KEY`, required integer hit count, required timestamp with time zone expiry. Atomic, fixed-window updates. |
| `audit_logs` | `id BIGSERIAL PRIMARY KEY`, required action text and JSONB event data on new installations. Administrative access is checked on the server. Audit reads use persisted identifiers and actions. |

The branch introduces no destructive database migration. An authorized future rollout needs the appropriate schema permissions and compatibility checks on a copy of the actual database. The production schema, distribution of roles and existing records were outside the test environment.

## Owner configuration before rollout

1. Privately invalidate the administrative password previously embedded in source and anywhere it was reused. Provision a fresh approved Admin using a database-owner session. The operator utility reads the new password from standard input, stores its salted scrypt hash and leaves an existing Admin intact. It requires Node 22.18 or compatible native TypeScript support and an initialized `users` table. For PowerShell 7, set the server-only `DATABASE_URL` through the normal secret manager, then run the following locally with the intended administrator email. Supply the password at the masked prompt.

   ```powershell
   $adminEmail = Read-Host 'Administrator email'
   Read-Host 'New administrator password' -MaskInput | node scripts/provision-admin.mjs $adminEmail
   ```

2. Replace the old scheduler bearer with a fresh server-only `CRON_SECRET`. Rotate previously public-prefixed Sentinel and OpenTopography credentials if configured on any build. Set `SENTINEL_CLIENT_ID`, `SENTINEL_CLIENT_SECRET` and `OPENTOPOGRAPHY_API_KEY` only in server configuration. Use a URL-restricted public Mapbox token for `NEXT_PUBLIC_MAPBOX_TOKEN`. Restrict any public WMTS configuration through its provider controls.
3. Invalidate old subscription bearer links and reissue affected unsubscribe links privately. The three former tracked data files are ignored and kept locally. Prior commits, clones, forks and deployments can still contain their old contents. Any history cleanup or production record changes require a separate owner decision.
4. For the Sheets backend, configure `GOOGLE_SHEETS_SCRIPT_URL` and `GOOGLE_SHEETS_SHARED_SECRET` on the app server and the matching secret in Apps Script Properties. The previous Apps Script deployment remains exposed if it accepted public reads. Retire that deployment when the owner authorizes the coordinated rollout. For PostgreSQL, configure `DATABASE_URL` and, where required, `PG_CA_CERT`.
5. Configure `EMAIL_USER`, `EMAIL_APP_PASSWORD` and a trusted application origin in `NEXT_PUBLIC_APP_URL` for subscription links. The default transport is Gmail. A custom transport uses `SMTP_HOST`, `SMTP_PORT` and `SMTP_SECURE`. A missing or failed mail transport blocks email verification. Inspect historical logs privately for legacy OTP or subscription-link logging, and apply the institution's retention process.

## Verification evidence

Windows · Node 22.18.0 · npm 10.9.3 · Next.js 15.5.29 · isolated PostgreSQL 17.6. The HTTP suite starts its own database, application and SMTP listener on loopback addresses. All account records and email messages are test fixtures. It creates a fresh Admin via the same operator utility documented above.

| Check | Expected | Observed |
|---|---|---|
| Production install and advisory check | Locked dependency tree resolves, patched production dependencies | Clean install succeeded. `npm audit --omit=dev` reported 0 known vulnerabilities, down from 18 findings in the initial Phase 2 dependency check. Next resolves PostCSS 8.5.34. Advisory results are time-specific. |
| `npm run lint` | No lint errors | Passed with 10 warnings on existing unused symbols, hook dependencies and an image element. |
| `tsc --noEmit --incremental false` | No TypeScript diagnostics | Passed. The production configuration also enforces type checks. |
| `npm run build` | Compile and prerender with a loopback-only database setting | Passed. Next generated 37/37 static-page build entries. DB-backed routes were exercised separately. |
| `node tests/phase2-security.mjs` | Public pages render, restricted access fails, approved roles and logout work | 37 HTTP expectations passed. Additional assertions checked page content, protected cookie attributes, email receipt and session revocation. |
| Apps Script VM fixture | Reject GET, missing secret and incorrect secret. Permit authenticated stats dispatch | All assertions passed. Google hosting and a real spreadsheet were outside this test. |

A scan of 45 emitted browser JavaScript files found zero matches for the selected legacy admin, scheduler and unsubscribe values or the former public provider-secret variable names. This checks specific known exposures and is independent of live credential revocation.

The HTTP cases include 401 responses for anonymous requests to sensitive APIs and an unconfigured scheduled job, 400 for Admin self-registration, 403 for a pending Analyst, HTTP 200 followed by a single-use email-code redemption, 403 for a Public account reading admin data, HTTP 400 for an invalid satellite product and 503 for missing satellite or terrain credentials. Tests exercise Admin approval and subsequent Analyst login initiation. The suite includes its expected HTTP status beside every case. An initial Windows fixture startup timed out during process handling. That fixture was stopped and removed, the launcher corrected and the suite rerun.

To reproduce, use the locked package installation, supply a loopback database URL for the build, then run the two scripts in `tests/`. The HTTP suite requires PostgreSQL binaries on PATH or in `PG_BIN`. It manages its own temporary directory. The configured Next build fetches its existing Google fonts. There was no authenticated production traffic, remote SMTP delivery, live provider success test, visual browser regression, load measurement or predictive evaluation in this phase.

## Thesis reconciliation

- **Chapter 2 and Figure 2.** Retain REMA as the sole institutional case. Distinguish Public, Analyst and Admin from external information providers. Environmental notifications support decisions. The role that approves a public notification remains a proposed implementation.
- **Chapter 3, Figures 3–9.** Show the browser requesting a session check, the password-to-email challenge, server-side role checks, and the separate server-to-provider exchange. Keep future Analyst notification approval and the scientific assessment/prediction sequences clearly marked as proposed wherever their end-to-end execution is pending.
- **Figure 10 and Tables 2–6.** Record the actual user, session, rate-limit and audit structures as implementation evidence. Document the subscription backend choice and the file-backed alert store. Keep proposed environmental data, result provenance, analysis type and prediction target fields distinct from this phase's actual storage.
- **Figure 11.** Identify the Next.js browser/server boundary, PostgreSQL, private credential-bearing adapters, public imagery configuration and optional Apps Script backend. Figure 1 describes REMA’s existing context and has no implementation-driven correction. No new UML notation was introduced for Table 1.
- **Figures 12–17 and Chapters 4–5.** Refresh screenshots against a later verified preview. Record software access-control tests separately from environmental model validation. Institutional benefits remain intended outcomes until evaluated. The thesis and images were left untouched.

## Modified file inventory

Paths are repository-relative. The three data-file removals below refer to Git tracking. The working copies are retained.

- `.gitignore`
- `README.md`
- `data/alerts.json`
- `data/audit-logs.json`
- `data/subscriptions.json`
- `docs/phase-2-rema-alignment.md`
- `google-apps-script/Code.gs`
- `google-apps-script/README.md`
- `next.config.ts`
- `package-lock.json`
- `package.json`
- `scripts/patch-pg-empty-password.mjs`
- `scripts/provision-admin.mjs`
- `scripts/reset-postgres-password.sh`
- `scripts/test-email-setup.ts`
- `src/app/(routes)/admin/page.tsx`
- `src/app/(routes)/ai-chat/page.tsx`
- `src/app/(routes)/community/page.tsx`
- `src/app/(routes)/insights/components/risk-analytics.tsx`
- `src/app/(routes)/insights/components/satellite-analytics.tsx`
- `src/app/(routes)/insights/page.tsx`
- `src/app/(routes)/map/components/risk-summary.tsx`
- `src/app/(routes)/map/page.tsx`
- `src/app/(routes)/references/page.tsx`
- `src/app/api/admin/stats/route.ts`
- `src/app/api/admin/users/route.ts`
- `src/app/api/alerts/route.ts`
- `src/app/api/audit-logs/route.ts`
- `src/app/api/auth/admin/login/route.ts`
- `src/app/api/auth/login/route.ts`
- `src/app/api/auth/otp/send/route.ts`
- `src/app/api/auth/otp/verify/route.ts`
- `src/app/api/auth/session/route.ts`
- `src/app/api/auth/signup/route.ts`
- `src/app/api/chat/route.ts`
- `src/app/api/notifications/send/route.ts`
- `src/app/api/notifications/subscribe/route.ts`
- `src/app/api/proxy/chirps/route.ts`
- `src/app/api/proxy/elevation/route.ts`
- `src/app/api/proxy/nasa-power/route.ts`
- `src/app/api/proxy/sentinel-hub/route.ts`
- `src/app/api/proxy/terrain/route.ts`
- `src/app/layout.tsx`
- `src/app/notifications/page.tsx`
- `src/app/page.tsx`
- `src/components/ClimateRiskPopup.tsx`
- `src/components/ai-risk-predictor.tsx`
- `src/components/auth-guard.tsx`
- `src/components/auth-modal.tsx`
- `src/components/climate-chat.tsx`
- `src/components/climate-notifications.tsx`
- `src/components/global-ai-assistant.tsx`
- `src/components/hero-section.tsx`
- `src/components/notify-me.tsx`
- `src/hooks/use-early-warning-alerts.ts`
- `src/lib/ai/config.ts`
- `src/lib/api/opentopography.ts`
- `src/lib/api/sentinel-hub.ts`
- `src/lib/audit.ts`
- `src/lib/auth/login.ts`
- `src/lib/auth/session.ts`
- `src/lib/context/prompt-builder.ts`
- `src/lib/db/alerts-db.ts`
- `src/lib/db/audit-logs-db.ts`
- `src/lib/db/google-sheets-db.ts`
- `src/lib/db/otps-db.ts`
- `src/lib/db/postgres.ts`
- `src/lib/email/mailer.ts`
- `src/lib/email/templates.ts`
- `src/lib/providers/query-provider.tsx`
- `src/lib/recommendations/risk-recommendations.ts`
- `src/lib/reports/export-report.ts`
- `src/lib/server/provider-request.ts`
- `src/lib/server/sentinel-products.ts`
- `src/lib/store/auth-store.ts`
- `src/lib/types/user.ts`
- `src/lib/utils/escape-html.ts`
- `tests/phase2-apps-script.mjs`
- `tests/phase2-security.mjs`
