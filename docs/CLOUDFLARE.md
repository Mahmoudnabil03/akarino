# Cloudflare Workers + D1 deployment

Akarino is deployed at **https://akarino.mahmoudnabil03.workers.dev**.

## Why Workers instead of Pages

This application uses Next.js 16 server rendering, Server Actions, route handlers, and Node APIs. Cloudflare Pages' `@cloudflare/next-on-pages` adapter supports Next.js 14.3 through 15.5.2, so it is not a compatible target for this application. The supported deployment here is **Cloudflare Workers with the OpenNext adapter**, with the same D1 binding that Pages Functions would use.

## Provisioned resources

- Worker: `akarino`
- D1 database: `akarino-db`
- D1 binding: `DB`
- D1 database ID: `0ca34348-211a-45fc-9cdd-b6bb7c631d76`
- D1 migrations: `server/db/d1-migrations/`
- Worker configuration: `wrangler.jsonc`
- OpenNext configuration: `open-next.config.ts`

The health endpoint reports the active persistence backend:

```text
GET /api/health
{ "status": "ok", "persistence": "cloudflare-d1", ... }
```

## Data model and safety

`server/db/repository.ts` selects D1 whenever the Cloudflare `DB` binding is available. Ordinary local Next.js development continues to use `data/local-store.json`.

D1 stores the complete organization state as a JSON document in `app_store`. Writes use optimistic revision checks: a competing write causes the transaction to reload and retry rather than overwriting newer data. Private integration credentials remain inside the server-side store and are removed by `publicState()` before state is returned to React.

This preserves the current supervised application model. If relational querying, per-tenant isolation, or high write contention becomes a requirement, migrate the document repository to normalized D1 tables in a separate, reviewed schema change.

## Queues and scheduled jobs

The application publishes Meta webhook work to the Cloudflare Queue `akarino-webhooks`. A separate Worker, `akarino-production-jobs`, consumes the queue, calls authenticated internal application endpoints, retries failed processing, and sends exhausted messages to `akarino-webhooks-dlq`.

The same jobs Worker also runs:

- Every 10 minutes: protected YouTube comment polling.
- Daily at 03:00 UTC: the retention job, which only runs when `RETENTION_JOB_ENABLED=true`.

Internal endpoints require `INTERNAL_JOBS_SECRET`. The webhook route falls back to the previous in-request processing only when the Queue binding or enqueue fails, so local development still works.

Deploy both Workers after changes:

```bash
npm run deploy
npm run deploy:jobs
```

## Production secrets already provisioned

The following encrypted Worker secrets were generated and stored through Wrangler; their values are not printed here and must not be committed:

- Main Worker `akarino`: `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY`, `TOKEN_ENCRYPTION_KEY`, `INTERNAL_JOBS_SECRET`.
- Jobs Worker `akarino-production-jobs`: `INTERNAL_JOBS_SECRET`.

A local backup was written to the ignored file `.env.production.local`. Move these values into the owner's password manager or secret manager, then delete that local backup. Cloudflare cannot display secret values after they are stored, so a lost backup must be handled by rotating the relevant key and reconnecting integrations.

## Firebase Authentication

Production login uses Firebase Authentication (email/password). The browser signs in with the Firebase SDK and sends the resulting ID token to a Server Action, which verifies it statelessly against Google's public X.509 signing certificates (`jose` `importX509` + `jwtVerify`) — no service-account secret is required on the Worker. The verified ID token is stored in the httpOnly `akarino-firebase-session` cookie, and membership is matched by the user's email against the team record in D1.

Current status: **live**. The Firebase project is `akarino` with the Email/Password provider enabled. The public web config is embedded in `lib/firebase.ts` (overridable via `NEXT_PUBLIC_FIREBASE_*` environment variables), and `FIREBASE_PROJECT_ID=akarino` is set as a Worker variable so the server can verify tokens. The login form uses Firebase when `hasFirebaseAuth` is true and falls back to demo login otherwise.

A bootstrap administrator (`admin@akarino.demo`) was created in Firebase to match the seeded D1 admin so login works immediately. **This uses the known demo password and must be replaced:** create a dedicated administrator account with a strong password (or your own email added to the Akarino team), then set `DEMO_MODE=false` and redeploy to remove demo access entirely.

To point the app at a different project, override `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`, and `NEXT_PUBLIC_FIREBASE_PROJECT_ID` as build variables and redeploy (the `NEXT_PUBLIC_*` values are inlined into the client bundle). Each team member must have a Firebase Auth user whose email matches their Akarino team email.

### Google sign-in and super-admin bootstrap

The login page also offers **Continue with Google** (`signInWithPopup` + `GoogleAuthProvider`). One-time Firebase console setup is required (these cannot be done from code):

1. **Enable the provider:** Firebase console → project `akarino` → **Authentication → Sign-in method → Google → Enable**.
2. **Authorize the domain:** **Authentication → Settings → Authorized domains** → add `akarino.mahmoudnabil03.workers.dev` (and any custom domain). Without this, the popup fails with `auth/unauthorized-domain`.

Self-serve super admin: a brand-new Google user is **not** admitted automatically. They become the super admin only by entering the `ADMIN_SETUP_CODE` secret in the "Admin setup code" field during Google sign-in. `firebaseGoogleAuthAction` verifies the ID token, and if the email is new and the code matches, it creates an active D1 team member with the `admin` role and signs them in. Existing members simply log in. With `ADMIN_SETUP_CODE` blank, code-based registration is disabled and admins must add members manually (Settings → Team).

### Google sign-up and join requests

The public **`/signup`** page lets team members request access either with **Google** (`firebaseGoogleSignUpAction`) or with **email + password** (`createUserWithEmailAndPassword` → `firebaseEmailSignUpAction`). Both paths verify the Firebase ID token server-side and share the same join-request flow:

- A **new email** creates an inactive pending team member (`requestedAt` set, `active: false`), posts an in-app notification for admins, and writes a `team.join_requested` audit entry. The user is told to wait for approval and cannot enter the workspace yet.
- An **already active** email is signed in directly (same as login).
- A **pending** or **disabled** email is rejected with a clear status message.
- Email/password sign-up asks for the full name (Firebase email tokens carry no `name` claim) and uses it for the pending member record.
- If the Firebase email account already exists, the form tries signing in with the entered password and routes through the same flow; a wrong password returns a clear "already registered" message.

Admins approve or reject requests in **Settings → Team → Join requests**, choosing the role at approval time (`approveTeamMemberAction` / `rejectTeamMemberAction`). The same page includes a search box to find any member or pending request by email or name. Approving activates the member, clears `requestedAt`, and lets them sign in with Google or email/password immediately. Meanwhile, the login Google button still supports the one-time `ADMIN_SETUP_CODE` bootstrap for the first admin.

`ADMIN_SETUP_CODE` is stored as an encrypted Worker secret. Rotate or clear it after the first admin is created to prevent further code-based signups.

## Production initialization

Do not initialize production data while the team still depends on demo accounts. After Firebase Auth is configured:

1. Set `ORGANIZATION_NAME`, `ORGANIZATION_PHONE`, `ORGANIZATION_EMAIL`, `PRODUCTION_ADMIN_NAME`, and `PRODUCTION_ADMIN_EMAIL` as build/runtime variables.
2. Create the matching Firebase Auth user with `PRODUCTION_ADMIN_EMAIL`.
3. Add that email to the team in Akarino (Settings → Team) with the admin role.
4. Sign in with that production administrator.
5. Open Settings → Privacy and use “تهيئة مساحة نظيفة” with confirmation `INITIALIZE`.
6. Export/backup D1 before this destructive replacement.
7. Import real inventory and add the real team before connecting a customer channel.

The initialization action replaces demo listings, conversations, leads, drafts, appointments, and notifications with an empty production workspace. It does not create Firebase Auth users by itself.

## Local development

```bash
npm install
npm run dev
```

No Cloudflare credentials are needed for the local JSON backend. To exercise the Workers runtime and a local D1 database:

```bash
npm run d1:migrate:local
npm run preview
```

Do not point local development writes at the production database unless that is explicitly intended.

## Deploy

Authenticate Wrangler using Cloudflare's normal login flow, then run:

```bash
npm run d1:migrate:remote
npm run deploy
```

`npm run deploy` builds with OpenNext and deploys `.open-next/worker.js` plus static assets. On Windows, `scripts/patch-opennext-windows.mjs` adds a copy fallback only when the OS denies symlink creation; it does not change application code or behavior on platforms where symlinks work.

After configuration changes, regenerate binding types:

```bash
npm run cf-typegen
```

## Environment variables and secrets

Set public application URLs as **build variables** in Workers Builds (and runtime variables where needed). Set secrets through Cloudflare's encrypted secret storage or `wrangler secret put`; never commit them or place them in `wrangler.jsonc`.

Required only when enabling the corresponding integration:

- `NEXT_PUBLIC_APP_URL=https://akarino.mahmoudnabil03.workers.dev` (or the final custom domain)
- Firebase Auth: `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID` (build variables)
- `OPENAI_API_KEY`, `AI_MODEL`
- `META_APP_ID`, `META_APP_SECRET`, `META_WEBHOOK_VERIFY_TOKEN`
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_OAUTH_REDIRECT_URI`
- `TOKEN_ENCRYPTION_KEY`, `YOUTUBE_POLL_CRON_SECRET`
- Sentry/Trigger.dev credentials as applicable

The deployed app uses the built-in deterministic agent. Firebase Auth is implemented and deployed but stays dormant until the Firebase build variables are set; until then the workspace uses demo login. External channel delivery stays disabled until the relevant production credentials and permissions are configured.

## Meta CRM Conversions API (Conversion Leads)

Lead-stage changes are uploaded to the Meta CRM dataset `1134165906136665` (Meta Graph `v27.0`) using the Conversion Leads payload:

- `event_name`: `Lead` (all stages; one event per lead stage)
- `action_source`: `system_generated`
- `custom_data.event_source`: `crm`
- `custom_data.lead_event_source`: `Akarino` (`META_CAPI_LEAD_EVENT_SOURCE`)
- `user_data`: SHA-256 hashed `em` and `ph` (normalized per Meta rules; local Egyptian `01XXXXXXXXX` numbers become `201XXXXXXXXX`), plus optional `lead_id` from `Lead.metaLeadId` when it is a valid 15-17 digit number
- `event_time`: UNIX seconds of the lead update
- `event_id`: deterministic `akarino:lead:<leadId>:<stage>` so Meta can deduplicate

### Configuration

Worker variables (already in `wrangler.jsonc`): `META_DATASET_ID=1134165906136665`, `META_CAPI_API_VERSION=v27.0`, `META_CAPI_LEAD_EVENT_SOURCE=Akarino`.

Secrets (never commit):

```bash
npx wrangler secret put META_CAPI_ACCESS_TOKEN
# Optional while verifying in Events Manager > Test Events:
npx wrangler secret put META_CAPI_TEST_EVENT_CODE
```

Get the access token from Events Manager > dataset `1134165906136665` > Settings > Conversions API > **Generate access token**. Remove `META_CAPI_TEST_EVENT_CODE` once verification is complete. Until `META_CAPI_ACCESS_TOKEN` is set, no events are enqueued.

### How events are sent

- Any committed store transaction that creates a lead (including the initial raw `new` stage) or changes `lead.qualification` enqueues one outbox record per `leadId:stage`. This covers manual lead edits, AI stage automation/accept/undo, draft approval, appointment confirmation and message ingestion.
- Records are stored in `secrets.capiEvents` with no raw or hashed customer data (only internal lead id, stage, status, attempts, trace id and timestamps). Re-saving the same stage or revisiting an already-recorded stage does not enqueue a duplicate.
- After commit, the outbox flushes pending events to `POST https://graph.facebook.com/v27.0/1134165906136665/events?access_token=...`. Failures remain recorded and retry automatically on later writes and every 10 minutes via `/api/internal/jobs/meta-capi` (up to 5 attempts). Events with no email, phone or valid Meta lead id are skipped because Meta requires at least one customer information parameter.
- `Lead.metaLeadId` is optional and currently has no UI/Lead Ads ingestion populating it; once Meta Lead Ads ingestion stores the `leadgen_id` there, every event for that lead includes `lead_id`.

### Verify

Send a test event without touching production data:

```bash
META_DATASET_ID=1134165906136665 \
META_CAPI_ACCESS_TOKEN=... \
META_CAPI_TEST_EVENT_CODE=TEST123 \
npm run meta:capi:test -- --email lead@example.com --phone +201005550182 --lead-id 1234567890123456
```

The result should show `"ok": true` and a `fbtraceId`; the event appears in Events Manager > Test Events. In production, open a lead with an email or phone and change its stage to verify a live event in Events Manager.

## Verification performed

- Remote D1 migration applied successfully.
- OpenNext production build completed.
- Worker deployed with startup time below the startup limit.
- Live `/api/health` returned `persistence: cloudflare-d1`.
- Browser login reached `/today`.
- Browser simulator submission completed and its unique marker was found in the remote D1 payload.
- D1 revision advanced after the simulator write.
- Arabic/English switch changed the document to `lang=en` and `dir=ltr`.
- The internal retention endpoint rejects missing credentials and returns a disabled response when `RETENTION_JOB_ENABLED` is not true.
- The main Worker and jobs Worker are deployed with the Queue producer/consumer bindings.
- Firebase ID-token verification is unit-tested against a locally generated RSA key and X.509 certificate (valid, expired, wrong-audience, and unknown-key cases).
- All 41 unit/integration tests and 8 Playwright journeys pass after the Firebase auth refactor; demo login and supervised workflows remain intact.
