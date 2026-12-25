# Architecture notes

## Runtime boundaries

- `app/(dashboard)`: Server Components read an organization-scoped snapshot and pass serializable data to product workspaces.
- `server/actions`: authenticated mutations. Role checks are repeated on the server; UI disabling is never the authorization boundary.
- `server/conversations`: normalized ingestion and draft generation shared by the simulator and external webhooks.
- `server/channels`: provider signatures, capabilities, normalization, polling, and outbound delivery. No React component calls a provider directly.
- `server/ai`: requirement extraction, inventory tools, Egyptian Arabic generation, factual checks, and evaluations.
- `server/calendar`: local conflict checks, Google OAuth/token handling, free/busy, and event synchronization.
- `server/db/repository.ts`: atomic single-process JSON pilot store. `getAppState()` strips all encrypted credentials and raw webhook events before returning data to the UI.
- `server/db/schema` + `server/db/migrations`: normalized managed-Postgres target, RLS, constraints, and Drizzle clients.

## Supervised message flow

1. Provider verifies the raw request signature.
2. A unique provider event is persisted in the private integration state.
3. Processing resolves contact/thread, stores one normalized message, and increments the conversation version.
4. Pending older drafts become stale.
5. The agent reads current available listings and approved knowledge, then produces Zod-validated output.
6. A pending draft is stored with source message, conversation version, references, qualification updates, confidence, and reasons.
7. Approval rechecks role, draft state, version, AI mode, listing availability, reply window, and provider capability.
8. An outbound message with an idempotency key is created before calling the adapter.
9. The adapter result becomes sent, failed, or uncertain. Uncertain delivery requires reconciliation, not blind retry.
10. Reviewer action/final text is saved. Edits create a proposed lesson; no raw conversation automatically changes the production agent.

## Calendar flow

1. A human chooses customer, available unit, agent, start, and end.
2. The mutation checks duration and overlapping confirmed appointments for both agent and unit.
3. The managed schema also has `btree_gist` exclusion constraints for concurrent production writes.
4. If Google is connected, the service refreshes credentials, checks free/busy, and creates/updates/cancels only dashboard-managed events.
5. An appointment-scoped Google extended property provides idempotency. Failures remain visible and retryable.

## Privacy boundaries

- OAuth tokens use AES-256-GCM and exist only inside `StoreData.secrets` / server credential tables.
- Raw provider payloads are not returned by `getAppState()`.
- Listing descriptions and customer messages are untrusted data, never system instructions.
- Public-comment replies do not include private contact information.
- Internal notes are a separate message kind and never sent by channel adapters.
- Sentry hooks remove request cookies, headers, and bodies.
- Export cells beginning with `=`, `+`, `-`, or `@` are escaped to reduce spreadsheet-formula injection risk.

## Production persistence

The current file repository makes the entire product self-contained for evaluation and supervised pilot demonstrations. It is deliberately not presented as multi-instance production persistence. Production runs on Cloudflare: the same repository API persists to D1 with optimistic revision checks, webhook processing flows through the `akarino-webhooks` Queue consumer, and scheduled jobs run from `workers/production-jobs.ts`. An optional managed-Postgres path remains defined by the included normalized schema (`server/db/schema/index.ts`); adopting it requires keeping transactions/locking at the service boundary and running two-organization RLS tests.
