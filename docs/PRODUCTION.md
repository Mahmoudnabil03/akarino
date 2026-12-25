# Production activation checklist

The current Cloudflare deployment uses Workers + D1 with **Firebase Authentication** for login. See `docs/CLOUDFLARE.md` for the live Worker, database binding, Firebase setup, migrations, deploy commands, and verification. The Supabase/Postgres steps below (including Supabase Auth) are the alternative managed-hosting path; do not configure both persistence/auth backends for the same environment.

## 1. Managed foundation (current: Cloudflare Workers + D1)

The live deployment is described in `docs/CLOUDFLARE.md`: the app runs on Cloudflare Workers via OpenNext, persists to D1, authenticates with Firebase Auth, and processes webhooks through the `akarino-webhooks` Queue with scheduled jobs in the jobs Worker. Before activating real traffic:

1. Apply the D1 migrations (`npm run d1:migrate:remote`) and confirm `/api/health` reports `persistence: cloudflare-d1`.
2. Create demo/development/production environments with separate keys and separate `TOKEN_ENCRYPTION_KEY` values.
3. Configure Firebase Auth (or keep demo login disabled with `DEMO_MODE=false`), backups, and retention jobs (`RETENTION_JOB_ENABLED`).
4. Set all variables from `.env.example` as Worker vars/secrets; never expose service-role, database, Meta, Google, AI, or encryption secrets through `NEXT_PUBLIC_`.

### Alternative: Supabase/Postgres hosting (optional, not deployed)

The normalized schema (`server/db/schema/index.ts`, `server/db/migrations/0000_initial.sql`) remains available as an alternative managed path. If you choose it: create the Supabase project, apply the migration after database-administrator review, replace the repository implementation with the managed Postgres store, configure Supabase Auth templates/redirects, verify RLS with two organizations, and scope Supabase Realtime to business tables only. Do not run two persistence backends for the same environment.

## 2. Meta Messenger and Instagram

1. Create a Meta developer app and add the required Messenger and Instagram products.
2. Use the existing linked Facebook Page and Instagram professional account.
3. Configure OAuth redirect: `https://YOUR_DOMAIN/api/oauth/meta/callback`.
4. Configure webhook: `https://YOUR_DOMAIN/api/webhooks/meta` and the verify token stored in `META_WEBHOOK_VERIFY_TOKEN`.
5. Subscribe the app/Page to the exact message/comment fields required by the current Graph version.
6. Request only necessary permissions and complete app review. Test with authorized Page/Instagram test users first.
7. Verify the 24-hour reply window and permitted content behavior using real conversations. Do not load test users into production customer analytics without marking them.
8. Revoke and rotate any token previously hard-coded in `SAMPLE_CODE.js`; never reuse it.

## 3. Google Calendar and YouTube

### Google Cloud setup (one-time, project owner)

1. In Google Cloud Console create/select a project, then enable **Google Calendar API** and **YouTube Data API v3** from *APIs & Services → Library*.
2. Configure *Google Auth Platform → Branding / Audience*:
   - App name, support email, and developer contact email.
   - While testing, add every agent's Google account as a **Test user** on the OAuth consent screen; otherwise Google rejects their consent.
   - When ready for all agents, publish the app. The requested `youtube.force-ssl` scope is sensitive/restricted, so Google may require OAuth verification before broad public use. Keep the app in testing with named test users until verification is approved.
3. Create an OAuth **Web application** client (*Google Auth Platform → Clients → Create client*):
   - Authorized JavaScript origin: `https://akarino.mahmoudnabil03.workers.dev`
   - Authorized redirect URI: `https://akarino.mahmoudnabil03.workers.dev/api/oauth/google/callback`
4. Copy the Client ID and Client secret. Never commit either value.

### Cloudflare Worker configuration

Public configuration goes in `wrangler.jsonc` `vars` (optional; defaults shown):

- `GOOGLE_OAUTH_REDIRECT_URI=https://akarino.mahmoudnabil03.workers.dev/api/oauth/google/callback`
- `GOOGLE_CALENDAR_ID=primary` (default calendar for a newly connected agent; each agent can change it in Settings)

Secrets go through Wrangler encrypted storage:

```bash
npx wrangler secret put GOOGLE_CLIENT_ID
npx wrangler secret put GOOGLE_CLIENT_SECRET
# TOKEN_ENCRYPTION_KEY already exists for production; reuse it or rotate deliberately.
npx wrangler deploy
```

The app activates Google only when `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `TOKEN_ENCRYPTION_KEY` are present. The existing `INTERNAL_JOBS_SECRET` (main Worker and jobs Worker) authorizes the scheduled `/api/jobs/youtube` call; `YOUTUBE_POLL_CRON_SECRET` is not required for the Cloudflare cron deployment.

### Required OAuth scopes

`openid`, `email`, `https://www.googleapis.com/auth/calendar.events`, `https://www.googleapis.com/auth/calendar.readonly`, `https://www.googleapis.com/auth/youtube.force-ssl`.

### Per-agent activation and verification

1. Each agent opens **Settings → Channels and Calendar → Connect Google calendar** and signs in with their own Google account. The callback binds the OAuth state to the logged-in Akarino session and stores tokens encrypted per user in `secrets.google[userId]`.
2. On connection, existing proposed/confirmed appointments assigned to that agent are synced automatically. Every created/updated Google Calendar event includes a **24-hour popup and email reminder** (`reminders.overrides` at `1440` minutes).
3. Book/reschedule a viewing from the calendar; verify the event appears on the assigned agent's calendar with the 24-hour reminder. Cancel it and verify the Google event is removed. Retry a failed sync and verify no duplicate event is created. Changing the selected calendar deletes old events best-effort and re-creates appointments in the new calendar.
4. Confirm Google free/busy conflicts block double-booking, and that revoked/expired tokens show the connection as needing reconnection. Reconnecting re-syncs the agent's upcoming appointments.
5. YouTube polling runs every 10 minutes via `workers/production-jobs.ts` → `/api/jobs/youtube` → `pollYouTubeComments`. It paginates comment threads, maps each authorized channel to the connected Google account, skips the owner's own comments, ingests new public comments as supervised conversations, and records the connection's `youtubeChannelId`.
6. Replies are posted through the connected Google account that owns the comment's channel (`comments?part=snippet`), falling back to the reviewer's or another connected account.

### YouTube messaging limitation

YouTube Data API v3 supports **public comments and public replies** only. It does **not** provide private messages/DMs. Akarino keeps YouTube conversations comment-only and rejects private sends; use a secure handoff to Messenger, WhatsApp, or another private channel for one-to-one follow-up.

## 4. TikTok

1. Keep `FEATURE_TIKTOK=false` until the exact official products and permissions are granted.
2. Confirm account type, region, comment/DM support, webhook signature format, and app-review approval for the granted API product.
3. Implement/test only the granted adapter operations. Keep unsupported states visible; never use browser bots or account-password automation.

## 5. Jobs and reliability

1. Webhook processing already runs on the `akarino-webhooks` Queue consumer and scheduled jobs (YouTube polling, reminders, CAPI outbox, retention, news, embedding backfill) run from `workers/production-jobs.ts`. Move AI generation, outbound sending, and other heavy flows onto durable queues if production load demands it.
2. Set per-provider queues/rate limits, bounded exponential backoff, and idempotency keys.
3. Preserve `uncertain` delivery after timeouts. Reconcile with the provider before retrying.
4. Rate limiting, backups, data-retention execution, and dead-letter visibility are now in place: a per-IP flood guard protects `/api/webhooks/meta` (add a Cloudflare WAF rate-limiting rule for stronger edge protection), `npm run db:backup` plus the scheduled `D1 backup` GitHub Action export the database, `RETENTION_JOB_ENABLED=true` runs the daily retention job, and dead letters raise an admin notification via `/api/internal/jobs/dlq-alert`. Remaining: set `SENTRY_DSN`/`NEXT_PUBLIC_SENTRY_DSN` and configure Sentry alerts (see docs/CLOUDFLARE.md).
5. Configure Sentry DSNs and alerts; verify no message bodies, tokens, cookies, or unnecessary personal data enter events.

## 6. Supervised pilot gate

1. Import real inventory and verify every price, availability, payment plan, and media URL.
2. Configure organization hours/timezone, sales playbook, approved FAQs/policies, agent assignments, and calendars.
3. Run all unit/integration/E2E tests, the deterministic agent evaluation suite, and a live-model evaluation (activation requires ≥90% on the live suite when a Workers AI binding is present).
4. Test rent, sale, no match, Arabic/English, negotiation, payment, public privacy, complaint, prompt injection, human request, stale inventory, stale drafts, and calendar conflicts on real authorized social test accounts.
5. Track review latency, edit rate, factual errors, failed/duplicate sends, handoffs, conflicts, and completed viewings during the pilot.
6. Keep automatic sending off. Any later automation requires a separate evaluation, named low-risk channel/intent rules, monitoring, rollback, and a global kill switch.
