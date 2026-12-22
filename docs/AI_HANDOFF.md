# Akarino AI handoff

## Starting point

This is the handoff for the local `codex/automation-work` branch at `437c833`. The branch tracks `origin/codex/automation-work`. At the last fetch, `origin/main` was `49af9a9`, with 12 commits absent from this branch and 5 local commits absent from `origin/main`. A rebase was attempted and aborted after conflicts. The branch preserves the local work. Recheck the current remote state before any integration and preserve both histories.

The project is a Next.js 16 / TypeScript application deployed through OpenNext on Cloudflare Workers. The local branch uses D1 through `server/db/d1-store.ts`, which currently stores an application document in `app_store`. A separate jobs Worker handles the Meta queue and scheduled work. Local development also has a file store. The last fetched `main` includes a different D1 persistence change, so the local storage description applies to this branch only.

Read `AGENTS.md` and the relevant installed Next.js guides in `node_modules/next/dist/docs/` before editing code. Preserve uncommitted work. Do not deploy unless the owner explicitly requests it. Keep Arabic and English interface strings consistent with `lib/i18n`.

## Integration baseline (2026-12-22)

Plan item 1 is complete on the local branch. `origin/main` was re-fetched and was still `49af9a9`; `origin/main` was merged into `codex/automation-work` (merge commit `5324d07`, parents `437c833` and `49af9a9`). Both histories are preserved; nothing has been pushed and nothing has been deployed. Deployment and the push of the merge remain owner decisions.

### Chosen storage approach

The remote D1 record-row scheme is the single persistence path on the combined branch. `server/db/d1-store.ts` writes each collection item as a row in `records` (migration `0002_records.sql`), keeps `app_store` as the seed/base payload plus revision counter, and guarded `transactD1` writes diff only record rows. The local branch had not modified `d1-store.ts`, so the remote version was taken as-is and then extended:

- `officeVisits` was added to `ARRAY_COLLECTIONS` and `developmentNews` is persisted as a singleton row. Without this, both would have been silently dropped by guarded writes, because that path never refreshes the `app_store` payload and only record rows survive. `tests/unit/d1-records.test.ts` now covers the round trip.
- `ReplyDraft.automation`, `KnowledgeEntry.launch`, `previousVersionId` version links and assignment history are ordinary record fields inside the `drafts`, `knowledge`, `leads` and `conversations` rows, so they persist with their parent records without extra work.
- Local development still uses the whole-document file store (`server/db/local-store.ts`); the remote `secrets.unansweredAlerts` normalization was kept.

### Access model reconciliation

Both branches had built independent role-access layers; the combined branch keeps one unified `server/auth/access.ts`:

- Kept from local: `hasGlobalLeadAccess`, `canAssignRecords` (admin-only), `canMutateConversation`/`canMutateLead`, `canAccessNotification`, `assignmentStatus`, `appendAssignmentHistory`/`AssignmentRecord`, and the assignment-history fields on leads and conversations.
- Kept from remote: `seesAll`, `assertConversationAccess`, `assertAppointmentAccess`, `scopeState`, and the codified semantics its tests enforce — audit logs are admin-only, import history is manager-and-above, appointments are scoped by `agentId` only, and manager global read is the `canViewAll` settings toggle.
- `scopeAppStateForUser` remains as a one-line alias of `scopeState`; `getAppStateForUser` was removed and its six call sites use the remote `getAppState(user, collections?)`.
- Manager global read accepts both `canViewAll` (remote, wired to the settings switch and seed) and `permissions.viewAllLeads` (local). Nothing sets `permissions.viewAllLeads` yet; it is a dormant stub pending an owner decision.
- `scopeState` now also scopes `officeVisits`: without global read, a user sees only visits assigned to them. Previously the local scope passed all office visits through to any signed-in user.
- Conflict resolutions kept both sides where they were complementary: calendar saving keeps the office-visit conflict check plus the remote agent-spoofing guard and conversation access assertion; lead updates keep the local history-based assignment flow plus the remote `followUpAt` field, agent-role validation and conversation access assertion; `assignConversationAction` keeps the local history-based implementation with the remote agent-only assignee validation.

### Verification on the combined branch

112 passing tests (the 89 local plus the 21 remote additions, including `access`, `action-access`, `lead-distribution`, `d1-records`, `revision`, `today`, `unanswered-alerts` and `agent-report`), clean `tsc --noEmit`, clean `eslint .`, and a successful `npm run cf:build` (OpenNext worker bundle). These are simulated-data checks; live inference, PDF conversion, real channel delivery and production D1 behavior remain unverified.

### Test hygiene fix (applied with the regression pass)

`tests/unit/lead-distribution.test.ts` called `resetDemoStore()` six times without setting `LOCAL_DATA_FILE`, so every `npm test` run overwrote the developer's `data/local-store.json` with the seed and then mutated it (disabling `user-mariam` and unassigning her conversations). The suite now isolates `LOCAL_DATA_FILE` to a per-PID temp file. Other suites were already isolated.

### Browser regression pass (2026-12-22)

- English-mode crash ("Objects are not valid as a React child") on pages that pass arrays of plain objects through props: `localizeReactNode` used `React.Children.map` on every array child. Fixed with an `isReactNodeLike` guard in `lib/i18n/localize.tsx`; every page now hydrates with zero object-child errors.
- Translation gaps in English mode: count-prefixed phrase lookup and new `exactDynamic` rules in `lib/i18n/translate.ts` (`التالية`, `مفعّلة`, `نتيجة`, `آخر تقييم`, `دروس مقترحة`, `تشغيلات موثقة`, `غير مسند (n)`, `بداية المحادثة · …`, assignment and org-settings sentences, `؟`→`?`); ` · `-segment and `label:`-prefix exact dictionary lookup; template literals moved to whole-child strings; `LocalizedTree` added to assignment and knowledge screens; `formatDate` replaces hardcoded `toLocaleDateString("ar-EG")` in `knowledge-library.tsx`.
- Remaining English-mode residue is customer-authored or inventory data rendered through the phrase fallback (contact names, message bodies, draft bodies, listing titles/areas, development-news titles, playbook prompt). These are not yet marked `data-no-translate`; full suppression for data nodes is a pending product decision.
- Hydration mismatch warnings remain on English `/inbox`, `/inventory` and `/review` (pre-existing: server language does not propagate to client-component SSR). They self-heal on hydration and are left for item 5.
- A transient React key warning was observed once on `/inbox` in dev; fresh single-page runs of `/today`, `/inbox`, `/leads` and `/review` were clean. Treated as dev/HMR noise; no code change.

### Item 2 delivery (message and calendar experience, 2026-12-22)

- **Visible outcomes and retry (2a).** `Message.processing` (`pending` / `completed` / `failed` / `skipped`, reason, updatedAt) is set to `pending` when supervised ingestion creates a draft and written by `processMessageAutomation`. `retryMessageAnalysisAction` / `retryMessageAutomation` retry only the analysis step and reuse already-completed actions for the same source message. Inbox bubbles, review context and `DraftReviewCard` show the outcome badge and a retry button for failed/skipped (non-stale) messages. Stale context (conversation version mismatch or a newer incoming message) is marked `skipped` with reason `stale_message` and changes nothing.
- **One coherent generation call (2b).** `agentOutputSchema` gained an optional `analysis` block (`messageAnalysisSchema`: suggested stage, exact-quote evidence, confidence, appointment fields). `generateEgyptianReply` fills it in the same model call as the reply, using the source message timestamp for relative dates; `ReplyDraft.analysis` persists it. `processMessageAutomation` never calls the model itself: it applies the saved analysis, or records `skipped` (`model_unavailable`) / `failed` (`analysis_failed`) via `modelRuntimeAvailable()`. A missing or malformed analysis cannot discard a valid reply (`.catch(undefined)`); the standalone `analyzeMessage` remains the retry path that backfills `ReplyDraft.analysis`. Displayed knowledge references are those attached to the actual draft.
- **Review controls and undo (2c).** `ReplyDraft.automation` now tracks `stageDecision` (`none` / `suggest` / `applied` / `undone` / `rejected`), `previousStage`, `stageChangedAt`, `stageResolvedBy` and appointment status `undone` with `undoneAt`. `acceptStageSuggestionAction` / `rejectStageSuggestionAction` require the lead to still be at `previousStage`. `undoAutomaticStageAction` restores the previous stage only while `lead.qualification` still equals the applied stage and no later `lead.updated` audit exists. `undoAutomaticBookingAction` cancels the office visit or viewing only if it is unchanged since creation and no later human save/reschedule/status audit exists; a synced viewing also calls `synchronizeGoogleAppointment` to remove the Google event. All controls live in `DraftReviewCard`.
- **Cairo date parser (2d).** `explicitCairoTime` in `lib/cairo-appointments.ts` now normalises Arabic/Persian digits and resolves: ISO dates; day-after-tomorrow; tomorrow/today in Arabic, Franco-Arabic and English; weekday names (next future occurrence; same weekday is ambiguous → draft); `D/M` and day + Arabic/English month (rolling to next year when past); prefixed clocks (`الساعة` / `ساعة` / `sa3a` / `at`); bare 24-hour `H:MM`; standalone `ص`/`م` suffixes and morning/evening words. Contradictory meridiems, bare 12-hour hours below 10, missing dates/times, and DST gaps/repeats return `null` so the appointment stays a draft. Labelled fixture file: `tests/unit/cairo-appointments.test.ts` (12 cases).
- **Automatic viewing sync (2e).** An auto-booked viewing starts with `syncStatus` `pending` (or `not_connected` when the agent has no connected calendar), then `processMessageAutomation` dispatches `synchronizeGoogleAppointment` and returns `syncAppointmentId`. Google failures leave the local booking intact; the review card shows the sync label (`قيد المزامنة` / `متزامنة` / `فشلت` / `محفوظة في عقارينو فقط`).
- **Product fixtures (2f).** `tests/unit/message-automation.test.ts` (15 tests) covers saved-analysis application across regenerated drafts, double-run idempotency, missing analysis skipped/failed plus retry backfill, viewing sync dispatch and not-connected state, stale version and superseded messages, booking conflict, unassigned lead notification, tentative request and DST-invalid time staying drafts, accept/reject suggestions, undo guards against later stage/visit/appointment changes, Google event removal on undo, and the retry server action.

### Meta CRM Conversions API (2026-12-22)

- Added Conversion Leads CRM CAPI support for dataset `1134165906136665` (`v27.0`): `server/meta/capi-payload.ts` (normalization, SHA-256 hashing, payload builder, Graph sender), `server/meta/capi-outbox.ts` (transactional outbox enqueue) and `server/meta/capi.ts` (lease-based dispatcher with retries).
- Both `transactD1` and `transactLocal` snapshot lead stages before a mutation and enqueue an outbox record for new leads and qualification changes. The outbox lives in `secrets.capiEvents` (no PII) and dedupes by `leadId:stage`, so the initial raw `new` stage and every later stage change are sent once.
- `repository.transact` flushes pending events after commit; `/api/internal/jobs/meta-capi` (called by the jobs Worker every 10 minutes) retries failures up to 5 attempts.
- Added `META_DATASET_ID`, `META_CAPI_API_VERSION`, `META_CAPI_LEAD_EVENT_SOURCE` Worker vars and documented `META_CAPI_ACCESS_TOKEN` / `META_CAPI_TEST_EVENT_CODE` secrets. Test sender: `npm run meta:capi:test`.
- `Lead.metaLeadId` is supported in the payload (optional); no Meta Lead Ads ingestion currently writes it.
- Unit coverage: `tests/unit/meta-capi.test.ts` (payload, hashing, outbox dedupe, flush/retry/lease, local-store hook) and `tests/unit/meta-capi-repository.test.ts` (post-commit dispatch and failure isolation). 153 unit tests, `tsc --noEmit` and `eslint .` pass. Live delivery awaits the dataset access token.

### Open decisions for the owner

- Audit logs are now hidden from all non-admins (remote policy, test-enforced). The inbox conversation-context panel therefore shows no per-conversation history for agents; the local branch had relevance-filtered audit visibility. Keep strict or restore filtered visibility.
- `assignLeadAction` (local-only) accepts any active user as assignee, while `assignConversationAction` and `updateLeadAction` are agent-only. Pick one policy.
- Decide whether to keep the dormant `permissions.viewAllLeads` stub or remove it in favor of `canViewAll`.
- The lead follow-up editor now displays `followUpAt` in office time (`officeInputValue`), but the save path parses the browser-local wall clock. Correct for browsers in the office timezone; consider `officeDateTimeToIso` for full correctness.
- Role isolation still requires the separately authorized review noted below; the merge unified the code but did not assess it.
- Housekeeping: an empty tracked file named `Basic` sits at the repository root (accidental commit in `1bfc4a3`); delete it or keep it.

## What has been delivered

| Area | Current implementation | Evidence |
| --- | --- | --- |
| Leads | Stage groups, last activity and next confirmed viewing or office visit, with the table still available | `app/(dashboard)/leads/page.tsx`, `components/leads/lead-stage-groups.tsx`, `lib/lead-stage-summary.ts` |
| Office calendar | Per-agent office visits, conflict checks, calendar controls and morning in-app reminders | `server/actions/office-visits.ts`, `lib/office-reminders.ts`, `server/calendar/office-reminders.ts`, `workers/production-jobs.ts` |
| Model | Workers AI binding `AI`, configurable `AI_MODEL`, default Gemma 4 26B; bounded structured output, timeout, retry and local fallback | `wrangler.jsonc`, `server/ai/workers-model.ts` |
| Messages | Visible per-message processing outcome (`Message.processing`) and retry for failed/skipped analysis; one model call produces the reply plus persisted `ReplyDraft.analysis`; review card offers stage suggestion accept/reject, stage undo and booking undo guarded against later human edits; stale messages are skipped; terminal stages remain manual. | `server/conversations/drafts.ts`, `server/conversations/automation.ts`, `server/actions/conversations.ts`, `lib/lead-stage-decisions.ts`, `components/review/draft-review-card.tsx` |
| Booking | Confirmed, explicit office visits and uniquely identified property viewings can be auto-booked. Expanded Cairo parser handles weekdays, named/numeric dates, day-after-tomorrow, ص/م and bare 24-hour clocks; ambiguous times, DST gaps and conflicts stay drafts. Auto-booked viewings dispatch Google sync and expose sync status. | `lib/cairo-appointments.ts`, `server/conversations/automation.ts`, `server/calendar/conflicts.ts`, `tests/unit/cairo-appointments.test.ts` |
| Knowledge | Project fields and proposed versions, approval and archival of the prior version. AI Studio has a project library with filters, Arabic/English text search and expiry display. Retrieval selects approved, unexpired entries. | `server/actions/knowledge.ts`, `components/ai-studio/knowledge-library.tsx`, `lib/knowledge-search.ts` |
| PDF | A conversion and source-quote extraction helper exists. It has no connected upload or storage workflow. | `server/ai/launch-extraction.ts` |
| Earlier product work | Inventory filters persist in the URL, conversation context includes internal notes and label suggestions, and Today has a development-news collector and scheduled refresh. | `components/inventory/inventory-workspace.tsx`, `components/inbox/conversation-context.tsx`, `components/inbox/internal-notes.tsx`, `lib/lead-labels.ts`, `lib/development-news.ts`, `workers/production-jobs.ts` |

## Where work stopped

The local implementation is a working foundation, with the following product gaps. Treat these as unverified in production.

- The requested role-access work and direct-access verification remain outside this handoff. The owner needs a separately authorized review before relying on role isolation. No access-control assessment was performed for this document. The 2026-12-22 merge unified the two divergent access implementations (see "Integration baseline" below) but did not change that assessment requirement.
- Message processing runs through the existing supervised-draft path. Meta queue processing exists, and other ingestion paths may run in-request. Each message now shows a processing outcome and can be retried from the UI, but there is still no dedicated durable AI job lifecycle; retries run synchronously in the request and local development without an AI binding always reports `skipped` (`model_unavailable`). Human takeover stops draft creation.
- The initial draft reply and its analysis come from one `generateEgyptianReply` call. The standalone `analyzeMessage` remains only as the retry path; its unused `reply_suggestion` is not displayed. Initial drafts get knowledge references for the actual draft; retry analysis uses its own retrieval for automation only.
- Automatic bookings cover explicit, unambiguous expressions with a 30-minute duration. The parser handles today, tomorrow, day-after-tomorrow, weekdays, ISO/numeric/named dates, Arabic/Franco-Arabic/English forms, ص/م suffixes and bare 24-hour clocks; ambiguous times, DST gaps/repeats and same-weekday references remain drafts. A property name or reference must uniquely match. Auto-booked viewings dispatch Google sync and show its status. There is no reschedule-from-message flow; use the existing manual calendar controls or undo the automatic booking.
- Stage changes and bookings are audited with old/new values and source information. Automatic stage changes, suggestions and bookings now have accept/reject/undo controls in the draft review card; undo is refused after later human edits. A later lead update can conservatively prevent an older message from changing the stage.
- `prepareLaunchPdf` is not called by a UI or action. There is no original-PDF storage, upload progress, persisted extraction job, or source-file link. Conversion can return `needs_text`, `too_long` or `unavailable`. Its source quotes have optional page numbers because conversion does not supply page mapping here.
- Project browsing lives inside AI Studio. A standalone knowledge page and role availability remain unfinished. Search is lexical, with Arabic normalization; there is no Vectorize integration. The library shows source names/snippets, not original PDF links.
- Live Workers AI output, Egyptian dialect quality, current model availability and cost against alternatives have not been checked in this branch. The chosen model is a candidate, with no verified claim that it is the cheapest fluent model.
- Earlier product plans require browser verification at phone, tablet and desktop widths in Arabic and English. Live news collection depends on configured, permitted feeds; the documented default enables none. Real channel delivery, Google sync and scheduled jobs have not been verified for this handoff.

## Remaining product plan

### 1. Establish the integration baseline

- Compare the local branch and current `origin/main` before combining changes. In particular, account for the remote D1 record-storage work and the local automation changes. Do not overwrite either history.
- Review product behavior on the combined branch, including persistence of optional `ReplyDraft.automation`, `KnowledgeEntry.launch`, version links and office visits. Capture the chosen storage approach in the handoff.
- Acceptance comes from a clean build and product regression tests on the combined branch. Keep deployment as an owner decision.

### 2. Finish the message and calendar experience — delivered (2026-12-22)

See "Item 2 delivery" above for implementation details and test coverage. Live Workers AI inference, real Google synchronization and real channel delivery were not exercised; the acceptance fixtures use simulated model output and mocked Google sync.

- Give each saved incoming message a visible processing outcome and a way to retry a failed analysis without repeating completed actions. Coordinate this with the existing queue and polling paths.
- Use one coherent reply-generation result with its actual knowledge references. Keep replies editable and human-sent. Show stage suggestions next to the source message with explicit accept/reject controls.
- Add a clear undo experience for automatic stage changes and bookings using the recorded history. Keep later human edits intact.
- Expand Cairo date parsing using labelled Egyptian Arabic, Franco-Arabic and English examples. Keep ambiguous dates and times as drafts. Add a way to identify an existing booking for reschedule/cancel and show the resulting changes.
- Connect automatic viewing creation to the existing calendar synchronization flow and expose pending or failed sync status. Verify duplicate messages, conflicts and concurrent booking attempts with product fixtures.
- Acceptance includes confirmed versus tentative visits, unassigned leads, daylight-saving boundaries, stale messages, repeated events and manual changes.

### 3. Connect the launch PDF workflow

- Add an upload and review experience for developer-launch PDFs. Persist the original file using an available storage service and associate it with the proposed version. Confirm storage availability and size limits before choosing a service.
- Connect `prepareLaunchPdf` to the upload workflow. Surface conversion failures and scanned/empty documents without generating facts. Process bounded excerpts and preserve source snippets or page references when available.
- Present extracted developer, compound, phase, location, unit types, areas, prices, payment terms, maintenance, reservation amount, dates and Arabic/English summaries for review. Missing values stay unknown.
- Publish only after explicit approval. Preserve previous versions and archive the prior approved version when a replacement is approved. Verify the source file can be opened from the published result.
- Acceptance includes text PDFs, scanned PDFs, extraction failure, edits before approval, replacement history and expired offers.

### 4. Complete knowledge browsing and citations

- Add a dedicated knowledge workspace using the existing project library. Browse developer → compound → launch and unit types, with location, developer, unit, price and delivery-year filters.
- Show the source PDF, approval date, expiry and key figures. Keep expired offers visible when requested and excluded from reply retrieval.
- Keep lexical search as the initial path. Evaluate multilingual embeddings only if search quality warrants the additional service and cost.
- Link each generated reply to the exact approved knowledge versions used. Test Arabic spelling variants, English, empty results and expired offers.

### 5. Close earlier product verification gaps

- Check inventory, inbox notes, lead labels, calendar and project library in Arabic and English at phone, tablet and desktop widths. Check keyboard navigation, long labels, loading, empty and failed-save states.
- Reconcile the primary-sales brief with legacy rental options still present in inventory, labels and deterministic replies. Preserve existing records and obtain the owner's product decision before changing behavior.
- Confirm permitted news feeds and publisher terms with the owner. Verify scheduled refresh, partial outages and stale display with approved feeds.
- Verify real channel delivery and calendar synchronization with owner-provided test accounts. Record live results separately from simulated test results.
- Evaluate the configured Cloudflare model with a labelled Egyptian/Franco-Arabic sample set. Compare quality, latency and cost against currently available alternatives before claiming it is the cheapest suitable model.

## Validation and handoff notes

The pre-merge implementation run reported 89 passing tests, successful typecheck, lint and `npm run cf:build`. After the 2026-12-22 merge (`5324d07`) the combined branch reported 112 passing tests with the same clean typecheck, lint and build. After the browser regression fixes and item 2, the branch reports 133 passing tests (31 files), clean `tsc --noEmit`, clean `eslint .` and a successful `npm run cf:build`. These checks used simulated model responses and mocked Google synchronization. They did not establish live inference, PDF conversion or production booking behavior. The Egyptian examples in `tests/unit/egyptian-automation.test.ts` and the labelled cases in `tests/unit/cairo-appointments.test.ts` exercise deterministic rules and hand-labelled model output, not live model accuracy.

Useful product test files include `tests/unit/message-automation.test.ts`, `tests/unit/cairo-appointments.test.ts`, `tests/unit/automation-product.test.ts`, `tests/unit/egyptian-automation.test.ts`, `tests/unit/office-reminders.test.ts`, `tests/unit/office-notification.test.ts`, `tests/unit/lead-stage-summary.test.ts` and `tests/unit/development-collector.test.ts`.

Existing documents can be stale. `docs/AI_AUTOMATION_PROGRESS.md` records the current phase status. `docs/PRODUCT_FEATURES.md` still describes an older OpenAI-based label flow, and `docs/ARCHITECTURE.md` includes historical persistence notes. Prefer the code on the current branch for implementation details.
