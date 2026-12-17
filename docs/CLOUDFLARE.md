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
- `OPENAI_API_KEY`, `AI_MODEL`
- `META_APP_ID`, `META_APP_SECRET`, `META_WEBHOOK_VERIFY_TOKEN`
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_OAUTH_REDIRECT_URI`
- `TOKEN_ENCRYPTION_KEY`, `YOUTUBE_POLL_CRON_SECRET`
- Sentry/Trigger.dev credentials as applicable

The deployed demo uses the built-in deterministic agent and demo login. External channel delivery stays disabled until the relevant production credentials and permissions are configured.

## Verification performed

- Remote D1 migration applied successfully.
- OpenNext production build completed.
- Worker deployed with startup time below the startup limit.
- Live `/api/health` returned `persistence: cloudflare-d1`.
- Browser login reached `/today`.
- Browser simulator submission completed and its unique marker was found in the remote D1 payload.
- D1 revision advanced after the simulator write.
- Arabic/English switch changed the document to `lang=en` and `dir=ltr`.
