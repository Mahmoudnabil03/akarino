# Production activation checklist

The current Cloudflare deployment uses Workers + D1 with **Firebase Authentication** for login. See `docs/CLOUDFLARE.md` for the live Worker, database binding, Firebase setup, migrations, deploy commands, and verification. The Supabase/Postgres steps below (including Supabase Auth) are the alternative managed-hosting path; do not configure both persistence/auth backends for the same environment.

## 1. Managed foundation

1. Create Supabase and Trigger.dev projects and a Vercel project.
2. Apply `server/db/migrations/0000_initial.sql` through Supabase migrations. Review it with your database administrator before running it on an existing project.
3. Replace the single-process JSON pilot repository with the managed Postgres repository implementation/deployment. The Drizzle target model is `server/db/schema/index.ts`. Do not run multi-user production on the local JSON store.
4. Create demo/development/production environments with separate keys and separate encryption keys.
5. Configure Supabase Auth email templates, site URL, redirect URLs, MFA for administrators, backups, and retention jobs.
6. Verify RLS with two different organizations. Test that raw webhook events and encrypted credential tables are inaccessible to browser users.
7. Configure Supabase Realtime only for the required business tables, not credential/raw-event tables.
8. Set all variables from `.env.example` in Vercel/Trigger.dev; never expose service-role, database, Meta, Google, AI, or encryption secrets through `NEXT_PUBLIC_`.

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

1. Create a Google Cloud OAuth Web client.
2. Add redirect: `https://YOUR_DOMAIN/api/oauth/google/callback`.
3. Configure the OAuth consent screen and scopes. YouTube access may require verification and a sensitive/restricted-scope review.
4. Connect each agent from Settings → Channels and Calendar, then choose the target calendar.
5. Test free/busy conflicts, event creation, rescheduling, cancellation, expired tokens, revocation, and duplicate retries.
6. Schedule `pollYouTubeComments` using Trigger.dev (`trigger/jobs.ts`). Alternatively protect the job route with a strong cron secret; Vercel cron support depends on the deployment plan.
7. YouTube is public comments/replies only. Configure the private-inquiry handoff to Messenger or a secure contact workflow.

## 4. TikTok

1. Keep `FEATURE_TIKTOK=false` until the exact official products and permissions are granted.
2. Confirm account type, region, comment/DM support, webhook signature format, and app-review approval for the granted API product.
3. Implement/test only the granted adapter operations. Keep unsupported states visible; never use browser bots or account-password automation.

## 5. Jobs and reliability

1. Deploy Trigger.dev jobs and move webhook processing, AI generation, outbound sending, token refresh, polling, calendar sync, imports, and evaluations onto durable jobs for production load.
2. Set per-provider queues/rate limits, bounded exponential backoff, and idempotency keys.
3. Preserve `uncertain` delivery after timeouts. Reconcile with the provider before retrying.
4. Add managed rate limiting (for example Upstash), backups, data-retention execution, and dead-letter visibility.
5. Configure Sentry DSNs and alerts; verify no message bodies, tokens, cookies, or unnecessary personal data enter events.

## 6. Supervised pilot gate

1. Import real inventory and verify every price, availability, payment plan, and media URL.
2. Configure organization hours/timezone, sales playbook, approved FAQs/policies, agent assignments, and calendars.
3. Run all unit/integration/E2E tests and the 11 agent evaluations.
4. Test rent, sale, no match, Arabic/English, negotiation, payment, public privacy, complaint, prompt injection, human request, stale inventory, stale drafts, and calendar conflicts on real authorized social test accounts.
5. Track review latency, edit rate, factual errors, failed/duplicate sends, handoffs, conflicts, and completed viewings during the pilot.
6. Keep automatic sending off. Any later automation requires a separate evaluation, named low-risk channel/intent rules, monitoring, rollback, and a global kill switch.
