# عقارينو — Akarino

**Arabic-first, supervised omnichannel real-estate sales operations.** Akarino unifies customer conversations from WhatsApp, Messenger, Instagram, YouTube, and a built-in simulator into one workspace, drafts replies with an Egyptian-Arabic AI agent that **every human approves before sending**, and manages the full sales pipeline: inventory, leads, viewings, reports, and team roles.

Live at **https://akarino.mahmoudnabil03.workers.dev** (Cloudflare Workers + D1). Arabic RTL and English LTR, light and dark themes, desktop and mobile.

## What it does

### Unified inbox & simulator
- Private-message and public-comment workflows share one model across channels, with filters, assignment, internal notes, delivery states (sent / pending / failed / uncertain), and audit history.
- New customer messages invalidate older pending drafts; the 24-hour reply window and channel capabilities are enforced at approval time.
- A built-in **simulator** runs the entire receive → draft → review → send loop with no external accounts (Admin only). It is a development tool: hidden from the UI, filters, and API when `DEMO_MODE=false` (production), and production workspaces never contain a simulator channel.

### Supervised Egyptian-Arabic AI agent
- Live replies run through **Cloudflare Workers AI** (Gemma 4, structured JSON via Zod); environments without the binding fall back to a deterministic Arabic rule engine — never to silence.
- Guardrails: no invented prices or availability, exact listing/currency verification, prompt-injection handling, public-comment privacy, human handoff for negotiation/contract/complaint intents.
- **Every AI reply requires human review**: approve, edit-and-send, reject (with optional structured reason and corrected reply), regenerate, or take over the conversation.

### AI learning loop (human-approved, nothing automatic)
- Grounded context per draft: active agent-version playbook, version-scoped knowledge, and bounded redacted conversation history.
- Human sales replies, draft edits, and rejection corrections become **proposed** knowledge candidates; only an admin can approve them into prompts.
- Hybrid semantic (bge-m3 embeddings) + keyword knowledge retrieval with safe fallback.
- Outcome signals (won/lost stages, completed viewings and office visits) can seed proposed lessons from redacted winning conversations.
- **Live-model evaluation** (rule-checked scenarios) must pass ≥90% before an agent version can be activated; rollback to archived versions is audited.

### Inventory, leads & viewings
- Rent/sale listings with exact prices, deposits, down payments, rooms, area, furnishing, amenities, media; XLSX/CSV import wizard with Arabic/English column mapping, preview, error reports, and confirmed commit.
- Leads with qualification stages, Meta Lead Ads IDs, and Meta Conversions API events; admin-only assignment queues for unassigned leads and conversations.
- Month/week/day/agenda calendar with Google Calendar sync (free/busy conflict checks, 24h reminders), office visits with morning reminders, and completion tracking.

### Operations & administration
- Today dashboard: unassigned-leads queue and assign button (Admin), review queue, today's timeline, qualified leads, system health, and development news.
- Reports: review latency, approval/edit/reject rates, channel conversion, viewing journey, delivery health, team workload.
- Team roles (Admin / Manager / Sales Agent) with strict server-side scoping, Firebase Auth (or demo login), organization settings, notification rules, privacy export, confirmed customer-data deletion, and admin audit logs.

## Architecture

| Layer | Choice |
|---|---|
| Framework | Next.js 16 (App Router, server actions) + React 19 + TypeScript |
| Styling | Tailwind CSS 4 with shared design tokens (`app/globals.css`), Radix UI primitives |
| Runtime | **Cloudflare Workers** via OpenNext; scheduled jobs + Queue consumer in a separate Worker (`workers/production-jobs.ts`) |
| Data | JSON record store on **Cloudflare D1** (optimistic revision checks); local `data/local-store.json` in development; optional Supabase/Postgres schema kept as an alternative path |
| Auth | Firebase Auth (stateless ID-token verification) or demo login in demo mode |
| AI | Workers AI binding (reply model + bge-m3 embeddings), deterministic fallback, feature flags `AI_SEMANTIC_RETRIEVAL` / `AI_LIVE_EVALUATION` |
| Libraries | FullCalendar, TanStack Table, ExcelJS, Zod, Drizzle (schema only), Sentry, Meta Pixel |

```text
app/          Routes: (dashboard) today·inbox·review·inventory·calendar·leads·ai-studio·analytics·settings, (auth) login·signup, api/*
components/   UI by feature (inbox, review, inventory, calendar, leads, settings, ai-studio, layout, ui primitives)
server/       Actions, auth & access, D1 repository, AI agent/context/learning/evaluations, channel adapters, calendar, privacy
lib/          Shared pure helpers: i18n dictionaries, formatting, validation schemas, feature flags
workers/      Cloudflare Queue consumer + cron jobs Worker
tests/        Vitest unit/integration (217 tests) + Playwright e2e journeys
docs/         Operations, architecture, and product documentation
```

The codebase is mapped by a **graphify knowledge graph** (`graphify-out/graph.json`, committed): AI agents and developers can query file/symbol relationships (`graphify query`, `path`, `explain`) instead of grepping blind. Run `graphify update .` after code changes.

## Quick start (local)

```bash
npm install
npm run dev
```

Open http://localhost:3000 and sign in with `admin@akarino.demo` / `demo1234` (also `sara@akarino.demo`, `youssef@akarino.demo`, `mariam@akarino.demo`). No API keys required — the deterministic agent, simulator, and demo data work offline. Reset demo data anytime:

```bash
npm run demo:reset
```

## Commands

```bash
npm run typecheck       # TypeScript
npm run lint            # ESLint
npm test                # Vitest unit + integration tests
npm run test:e2e        # Playwright journeys (starts Next on port 3100)
npm run build           # OpenNext production build
npm run preview         # build + Workers preview
npm run deploy          # deploy the main Worker
npm run deploy:jobs     # deploy the Queue consumer + cron jobs Worker
npm run d1:migrate:local / d1:migrate:remote   # D1 schema
npm run db:backup                             # export production D1 to backups/
```

## Configuration

Copy `.env.example` and fill only what you enable — never commit real values.

- **Firebase Auth:** `NEXT_PUBLIC_FIREBASE_*` build variables + Email/Password provider. Without them the workspace uses demo login.
- **AI:** replies run through the Workers AI binding; `AI_MODEL` optionally overrides the default model. `AI_SEMANTIC_RETRIEVAL` / `AI_LIVE_EVALUATION` toggle the learning-loop features.
- **Channels:** Meta (app ID/secret, webhook verify token), Google (OAuth client + `TOKEN_ENCRYPTION_KEY` for AES-256-GCM token storage), YouTube via Google, TikTok behind a feature flag.
- **Jobs:** `INTERNAL_JOBS_SECRET` authorizes scheduled internal routes. Sentry DSNs for monitoring (hooks redact cookies, headers, and bodies).

External secrets are server-side only; OAuth tokens are encrypted and excluded from client state.

## Deployment

Production runs on Cloudflare Workers with OpenNext and the D1 database `akarino-db`; `/api/health` reports `persistence: cloudflare-d1` when the binding is active. Webhook processing flows through the `akarino-webhooks` Queue; cron jobs (YouTube polling, reminders, CAPI outbox, retention, news, embedding backfill) run from the jobs Worker. See:

- `docs/CLOUDFLARE.md` — Workers + D1 resources, secrets, verification.
- `docs/PRODUCTION.md` — activation checklist for external services.
- `docs/ARCHITECTURE.md` — repository, access model, and security boundaries.
- `docs/USER_INPUTS.md` — exact credentials/information the owner must provide.
- `docs/UI_INVENTORY.md` — feature-by-feature UI checklist (roles, routes, deep links).
- `docs/AI_LEARNING_LOOP_PLAN.md` — the learning-loop design this build implements.
- `examples/inventory.csv` — sample import file.

## Testing

217 Vitest tests cover Arabic requirement extraction, injection/privacy/currency guards, Meta signatures and normalization, inventory mapping, calendar conflicts, the learning loop (context builder, candidates, hybrid retrieval, live-evaluation checks), D1 record storage, retention, and production initialization. Playwright covers the core supervised journeys and mobile drawers. First browser run: `npx playwright install chromium`.
