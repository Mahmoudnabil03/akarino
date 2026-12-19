# عقارينو — Sales Agent

Arabic-first, supervised omnichannel real-estate sales operations built with Next.js 16, React 19, TypeScript, Tailwind CSS, Radix UI, Firebase Auth, Cloudflare D1, Drizzle, Trigger.dev, Vercel AI SDK, ExcelJS, TanStack Table, and FullCalendar.

## Run the complete local workspace

```bash
npm install
npm run dev -- --port 3100
```

Open **http://localhost:3100**.

- Email: `admin@akarino.demo`
- Password: `demo1234`
- No API keys are required.
- Other demo users: `sara@akarino.demo`, `youssef@akarino.demo`, and `mariam@akarino.demo` with the same demo password.

The app creates `data/local-store.json` automatically. Reset all demo work:

```bash
npm run demo:reset
```

> The JSON repository is intentionally a self-contained, single-process local backend. It is not a serverless or multi-instance database. On Cloudflare Workers the same repository API automatically uses the bound Cloudflare D1 database with optimistic revision checks. The normalized Supabase/Postgres schema remains available as an alternative managed deployment path.

## What is implemented

### Operations
- Arabic RTL shell, responsive navigation, global customer/listing search, notifications, integration health, loading/error/empty states.
- Today queue prioritized by review wait time, viewing timeline, qualified leads, failed sends, and integration actions.
- Analytics for review latency, approval/edit/reject rates, handoffs, qualified leads by channel, viewings, delivery health, sync conflicts, and team workload.

### Inventory
- Rent/sale listing CRUD and availability management.
- Exact prices, deposits/down payments, rooms, area, furnishing, amenities, media, and payment details.
- Real XLSX template and XLSX/CSV server parser, 5 MB/2,000-row limits, Arabic/English column aliases, additions/updates/duplicates/errors, four-step preview and confirmed commit.
- Original row/error retention, XLSX error reports, optional-field preservation, and spreadsheet-formula injection protection in exports.

### Unified inbox and simulator
- Private-message and public-comment workflows across a shared model.
- Simulator messages create contacts, conversations, leads, messages, and supervised drafts.
- Filters, assignment, internal notes, manual replies, delivery/failure/uncertain states, AI pause, takeover, resume, audit history, lead editing, matching units, and appointments.
- New messages invalidate pending older drafts.
- Supabase Realtime refresh hook activates when public Supabase configuration is present.

### Egyptian Arabic agent and approval
- Natural Egyptian Arabic deterministic agent for offline use; optional live model through Vercel AI SDK and OpenAI.
- Runtime requirement extraction, rent/sale distinction, current-inventory retrieval, up to two recommendations, and clear no-match replies.
- Zod-validated structured output and exact listing/currency checks.
- Human review forced for every AI reply. Approve, edit/send, reject, regenerate, and take over.
- Version, availability, AI-mode, capability, and reply-window checks at approval time.
- Controlled outbox with idempotency keys. Uncertain delivery is never blindly retried.
- Reviewer edits become proposed knowledge, not automatic training.

### Viewings and Google
- Month/week/day/agenda calendar, agent/listing/type/status/sync filters, booking drawer, rescheduling, cancellation, and completion.
- Transactional same-agent and same-unit conflict checks plus PostgreSQL exclusion constraints in the production migration.
- Google OAuth, AES-256-GCM token encryption, free/busy rechecks, dashboard-managed event create/update/cancel, and duplicate-event protection using an appointment-scoped extended property.
- Disconnected, failed, conflict, pending, and synced states remain visible.

### Controlled learning and administration
- Sales playbook, FAQs, policies, examples, proposed reviewer lessons, administrator approval, agent versions, activation/rollback, and isolated test laboratory.
- Eleven executable evaluation scenarios. Activation requires a passing score of at least 90%; activation resets automation off.
- Automation is globally disabled and per-rule controls are intentionally read-only in this supervised release.
- Team roles, organization hours, notification rules, privacy export, confirmed customer-data deletion, demo reset, and administrator audit logs.

### Social adapters
- Meta OAuth and long-lived Page token exchange, linked Instagram professional-account lookup, raw-body HMAC verification, webhook deduplication, normalization, ingestion, private replies, and public-comment replies.
- YouTube OAuth through Google, scheduled comment polling, normalized public-comment ingestion, public replies, and explicit no-private-message behavior.
- TikTok is behind a feature flag and signature/capability checks. It never reports unsupported sending as successful.
- Trigger.dev definitions for YouTube polling and evaluation; local Next `after()` fallback for webhook processing.

## Useful commands

```bash
npm run typecheck     # TypeScript
npm run lint          # ESLint / React compiler rules
npm test              # Vitest unit + integration tests
npm run test:e2e      # Playwright; starts Next on port 3100
npm run build         # production Next.js build
npm run start         # serve the production build
npm run demo:reset    # restore demo data
```

For first-time browser testing:

```bash
npx playwright install chromium
```

## Configuration

Copy `.env.example` to `.env.local` only when you are ready to add services. Never commit real values.

- **Offline/default:** `DEMO_MODE=true`; all external secrets blank.
- **AI:** set `OPENAI_API_KEY` and `AI_MODEL`. Without them, the deterministic Arabic engine remains available.
- **Firebase Auth:** set `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`, and `NEXT_PUBLIC_FIREBASE_PROJECT_ID` as build variables, enable the Email/Password provider, and create each team member's Firebase user with their Akarino email. The Worker verifies Firebase ID tokens statelessly (no service-account secret). Set `DEMO_MODE=false` to remove demo login. Supabase is optional and only needed for the alternative Postgres/Realtime path (`DATABASE_URL`).
- **Meta:** app ID/secret, webhook verify token, Graph version, public HTTPS app URL, and token encryption key.
- **Google/YouTube:** OAuth client ID/secret, exact callback URL, Calendar ID, encryption key, and polling secret.
- **TikTok:** enable only after official capabilities and app-review permissions are granted for the account and region.
- **Jobs/monitoring:** Trigger.dev and Sentry credentials. Sentry hooks redact request cookies, headers, and bodies.

Generate a 32-byte encryption key:

```bash
openssl rand -base64 32
```

Only public Firebase web config, public app URL, and public Sentry DSN may use `NEXT_PUBLIC_`. OAuth access/refresh tokens are encrypted and excluded from the state sent to React.

## Cloudflare Workers + D1

The application is deployed at **https://akarino.mahmoudnabil03.workers.dev** and uses the remote D1 database `akarino-db`. `/api/health` reports `persistence: cloudflare-d1` when the D1 binding is active.

```bash
npm run d1:migrate:local   # local D1 schema
npm run preview            # OpenNext build + Workers preview
npm run d1:migrate:remote  # remote D1 schema
npm run deploy             # OpenNext build + main Workers deployment
npm run deploy:jobs        # Cloudflare Queue consumer + scheduled jobs Worker
```

Cloudflare Pages is not a compatible target for this Next.js 16 application; deployment uses Cloudflare Workers with OpenNext and D1. See `docs/CLOUDFLARE.md` for resource IDs, persistence behavior, secrets, and verification steps.

## Important deployment boundary

The complete supervised product is runnable locally and on Cloudflare Workers. Local development uses the JSON store; Cloudflare uses D1. External production channels still require their managed services, account permissions, OAuth/webhook configuration, and secrets. The alternative Supabase/Postgres target remains defined in `server/db/schema/index.ts` and `server/db/migrations/0000_initial.sql`.

See:

- `docs/CLOUDFLARE.md` — Workers + D1 deployment and verification.
- `docs/PRODUCTION.md` — deployment and external-service checklist.
- `docs/USER_INPUTS.md` — exact information and credentials needed from the owner.
- `examples/inventory.csv` — sample import.

## Test coverage

- Arabic requirement extraction and exact/no-match responses.
- Prompt injection, public privacy, negotiation, and factual currency guards.
- Meta signatures and normalization, capabilities, and reply windows.
- Inventory mapping, duplicates, invalid rows, optional-field safety, and template generation.
- Calendar boundaries, same-agent/unit conflicts, and durations.
- Structured output and all 11 evaluation scenarios.
- External-event deduplication and stale-draft invalidation.
- Playwright user journeys for the core supervised workflows and mobile drawers.
