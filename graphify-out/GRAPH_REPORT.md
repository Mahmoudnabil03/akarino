# Graph Report - akarino  (2026-12-25)

## Corpus Check
- 249 files · ~224,183 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 6 file(s) not represented in the graph (top: .jsonc 2, .example 1, (none) 1)

## Summary
- 3386 nodes · 6899 edges · 223 communities (63 shown, 160 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 15 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `0ef187d6`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- cloudflare-env.d.ts
- collector.ts
- meta/index.ts
- ai-studio-workspace.tsx
- dependencies
- capi-payload.ts
- today/page.tsx
- auth.ts
- ServiceWorkerGlobalScope
- Event
- transact
- conversations.ts
- egyptian-agent.ts
- login/page.tsx
- cairo-appointments.ts
- utils.ts
- repository.ts
- 0000_initial.sql
- schema/index.ts
- package.json
- google.ts
- env.ts
- importer.ts
- session.ts
- d1-store.ts
- internal.ts
- ArtifactsRepo
- seed.ts
- db/types.ts
- context.ts
- translate.ts
- Console
- scripts
- vitest
- TransformStream
- URL
- smoke-assignment.mjs
- workers-model.ts
- leadgen.ts
- compilerOptions
- settings-workspace.tsx
- URLSearchParams
- Container
- DurableObjectStorage
- BrowserRun
- Element
- Headers
- SubtleCrypto
- meta/route.ts
- meta/callback/route.ts
- Blob
- Body
- FormData
- URLPattern
- i18n-coverage.mjs
- DurableObjectState
- Flagship
- next
- local-store.ts
- StoreData
- StreamError
- automation.ts
- Span
- calendar-workspace.tsx
- capi-outbox.ts
- R2ObjectBody
- Socket
- AgentMemoryProfile
- ByteLengthQueuingStrategy
- WritableStream
- DurableObjectTransaction
- ReadableStream
- WorkflowInstance
- WritableStreamDefaultWriter
- @sentry/nextjs
- schemas.ts
- findAppointmentConflict
- Ai
- AiSearchInstance
- BrowserRunDevtools
- DurableObject
- DurableObject
- DurableObjectNamespace
- R2Bucket
- Vectorize
- fix_mojibake.py
- AiSearchNamespace
- ReadableStreamBYOBReader
- VectorizeIndex
- overrides
- AiSearchItem
- AiSearchItems
- Artifacts
- D1Database
- D1PreparedStatement
- ImageHandle
- KVNamespace
- ReadableByteStreamController
- ReadableStreamDefaultReader
- StreamScopedCaptions
- TextDecoder
- tracing
- @fullcalendar/interaction
- AiGateway
- Comment
- DurableObjectFacets
- ForwardableEmailMessage
- ExecutionContext
- HostedImagesBinding
- HTMLRewriter
- HTMLRewriterDocumentContentHandlers
- ReadableStreamBYOBRequest
- ReadableStreamDefaultController
- StreamBinding
- StreamVideoHandle
- StreamWatermarks
- SyncKvStorage
- Text
- TextEncoder
- TransformStreamDefaultController
- Table
- Workflow
- (dashboard)/layout.tsx
- AbortController
- AiSearchJob
- AiSearchJobs
- AutoRAG
- cache
- Crypto
- D1DatabaseSession
- EndTag
- EventContext
- EventPluginContext
- ExecProcess
- HTMLRewriterElementContentHandlers
- ImagesBinding
- ImageTransformationResult
- ImageTransformer
- MediaTransformationResult
- Performance
- Queue
- R2MultipartUpload
- StreamScopedDownloads
- Module
- WebSocketRequestResponsePair
- add-translations.mjs
- production-jobs.ts
- AgentMemoryNamespace
- AwsCredentialBinding
- __BaseEnv_CloudflareEnv
- BasicImageTransformations
- CacheContext
- NodeStyleServer
- PipelineTransformationEntrypoint
- WorkflowEntrypoint
- WorkflowStep
- ColoLocalActorNamespace
- Datagram
- DurableObjectId
- HelloWorldBinding
- HyperdriveDynamicApi
- MediaTransformer
- Message
- MessageBatch
- RequestInitCfPropertiesVaryHeader
- SqlStorage
- ToMarkdownService
- Global
- Memory
- WorkerLoader
- WorkerStub
- WritableStreamDefaultController
- 0001_d1_store.sql
- AnalyticsEngineDataset
- AnalyticsSQLBinding
- AnthropicCredentialBinding
- CacheStorage
- Pipeline
- NonRetryableError
- CloudflareAccessContext
- DispatchNamespace
- DocumentEnd
- EventListenerObject
- GcpCredentialBinding
- Hyperdrive
- IncomingRequestCfPropertiesBotManagement
- MediaBinding
- MediaTransformationGenerator
- MessageChannel
- Navigator
- OidcTokenBinding
- OpenAiCredentialBinding
- R2Checksums
- RateLimit
- RealtimeKitBinding
- ResponseFunctionToolCall
- StubBase
- ScheduledController
- Scheduler
- SecretsStoreSecret
- SendEmail
- StreamVideos
- TraceItemFetchEventInfoRequest
- UnsafeTraceMetrics
- CompileError
- Instance
- RuntimeError
- WebSearch
- postcss.config.mjs
- 0002_records.sql
- Base_Ai_Cf_Google_Gemma_4_26B_A4B_It
- __DURABLE_OBJECT_BRAND
- onRequest
- __RPC_STUB_BRAND
- __RPC_TARGET_BRAND
- __WORKER_ENTRYPOINT_BRAND
- __WORKFLOW_ENTRYPOINT_BRAND
- @playwright/test
- data-deletion/route.ts
- extract-strings.mjs

## God Nodes (most connected - your core abstractions)
1. `transact()` - 106 edges
2. `requireUser()` - 101 edges
3. `audit()` - 80 edges
4. `actionError()` - 69 edges
5. `now()` - 68 edges
6. `next` - 67 edges
7. `actionOk()` - 65 edges
8. `LocalizedTree()` - 53 edges
9. `readStore()` - 52 edges
10. `requireRecord()` - 51 edges

## Surprising Connections (you probably didn't know these)
- `GET()` --calls--> `requireUser()`  [EXTRACTED]
  app/api/oauth/meta/start/route.ts → server/auth/session.ts
- `POST()` --calls--> `simulateIncomingAction()`  [EXTRACTED]
  app/api/simulator/messages/route.ts → server/actions/conversations.ts
- `generateMetadata()` --calls--> `getLanguage()`  [EXTRACTED]
  app/privacy/page.tsx → lib/i18n/language.ts
- `generateMetadata()` --calls--> `getLanguage()`  [EXTRACTED]
  app/terms/page.tsx → lib/i18n/language.ts
- `runTest()` --calls--> `testAgentAction()`  [EXTRACTED]
  components/ai-studio/ai-studio-workspace.tsx → server/actions/knowledge.ts

## Import Cycles
- None detected.

## Communities (223 total, 160 thin omitted)

### Community 0 - "cloudflare-env.d.ts"
Cohesion: 0.00
Nodes (985): AgentMemoryGetSummaryOptions, AgentMemoryGetSummaryResponse, AgentMemoryIncomingMemory, AgentMemoryIngestOptions, AgentMemoryListMemoriesOptions, AgentMemoryListMemoriesResult, AgentMemoryMemory, AgentMemoryMemoryListEntry (+977 more)

### Community 1 - "collector.ts"
Cohesion: 0.13
Nodes (23): canonicalNewsUrl(), DevelopmentNews, locations, NewsCandidate, NewsFeedState, NewsTopic, normalizedHeadline(), Publisher (+15 more)

### Community 2 - "meta/index.ts"
Cohesion: 0.19
Nodes (13): instagramAdapter, messengerAdapter, MetaPlatform, whatsappAdapter, simulatorAdapter, tiktokAdapter, ChannelAdapter, NormalizedIncoming (+5 more)

### Community 3 - "ai-studio-workspace.tsx"
Cohesion: 0.12
Nodes (26): DashboardError(), AiStudioWorkspace(), runTest(), kindLabels, knowledgeStatuses, sourceLabels, KnowledgeLibrary(), LaunchFields() (+18 more)

### Community 4 - "dependencies"
Cohesion: 0.04
Nodes (50): dependencies, clsx@^2.1.1, date-fns@^4.1.0, drizzle-orm@0.45.4, exceljs@4.4.0, fast-xml-parser@^5.12.1, @fullcalendar/core@6.1.22, @fullcalendar/daygrid@6.1.22 (+42 more)

### Community 5 - "capi-payload.ts"
Cohesion: 0.12
Nodes (28): CapiConfig, CapiFlushSummary, claimEvent(), currentConfig(), deliverEvent(), finalizeEvent(), flushPendingCapiEvents(), isFlushable() (+20 more)

### Community 6 - "today/page.tsx"
Cohesion: 0.08
Nodes (40): analyticsCutoff(), AnalyticsPage(), dynamic, median(), metadata, percentage(), dynamic, InboxPage() (+32 more)

### Community 7 - "auth.ts"
Cohesion: 0.06
Nodes (37): friendlyAuthError(), GoogleIcon(), LoginForm(), resendVerification(), signInWithGoogle(), submit(), authErrorCode(), friendlyAuthError() (+29 more)

### Community 8 - "ServiceWorkerGlobalScope"
Cohesion: 0.04
Nodes (7): AbortSignal, EventSource, EventTarget, MessagePort, ServiceWorkerGlobalScope, WebSocket, WorkerGlobalScope

### Community 9 - "Event"
Cohesion: 0.04
Nodes (12): CloseEvent, CustomEvent, EmailEvent, ErrorEvent, Event, ExtendableEvent, FetchEvent, MessageEvent (+4 more)

### Community 10 - "transact"
Cohesion: 0.12
Nodes (58): AiStudioPage(), dynamic, metadata, SettingsWorkspace(), addMember(), connectWhatsApp(), deleteData(), initializeProduction() (+50 more)

### Community 11 - "conversations.ts"
Cohesion: 0.14
Nodes (47): confirmAssign(), confirmUnassign(), redactPersonalData(), processTeamSignUp(), acceptStageSuggestionAction(), accessTokenFor(), addInternalNoteAction(), approveDraftAction() (+39 more)

### Community 12 - "egyptian-agent.ts"
Cohesion: 0.13
Nodes (33): AgentOutput, agentOutputSchema, buildDeterministicReply(), detectIntent(), DeterministicReplyInput, EgyptianReplyInput, generateEgyptianReply(), generateEgyptianReplyWithMeta() (+25 more)

### Community 13 - "login/page.tsx"
Cohesion: 0.13
Nodes (21): LoginPage(), metadata, SignupPage(), generateMetadata(), PrivacyPage(), generateMetadata(), TermsPage(), BrandLogo() (+13 more)

### Community 14 - "cairo-appointments.ts"
Cohesion: 0.13
Nodes (20): run(), saveKnowledge(), launchFromForm(), addDays(), appointmentDecision(), ARABIC_MONTHS, cairoLocalToIso(), cairoTomorrow() (+12 more)

### Community 15 - "utils.ts"
Cohesion: 0.10
Nodes (38): AssignAgentControl(), AssignmentHistory(), AssignmentSummary(), ConversationContext(), saveLead(), InboxWorkspace(), run(), submitComposer() (+30 more)

### Community 16 - "repository.ts"
Cohesion: 0.06
Nodes (30): GET(), GET(), server-only, output, file, source, files, files (+22 more)

### Community 17 - "0000_initial.sql"
Cohesion: 0.14
Nodes (36): agent_versions, appointment_agent_start_idx, appointment_events, appointment_org_start_idx, appointments, audit_logs, audit_org_time_idx, automation_rules (+28 more)

### Community 18 - "schema/index.ts"
Cohesion: 0.05
Nodes (35): agentVersions, aiModeEnum, appointmentEvents, appointments, appointmentStatusEnum, auditLogs, automationRules, calendarConnections (+27 more)

### Community 19 - "package.json"
Cohesion: 0.07
Nodes (40): description, devDependencies, @cloudflare/workers-types@^5.20261214.1, drizzle-kit@^0.31.10, eslint@^9.39.4, eslint-config-next@16.5.1, jsdom@^29.0.0, postgres@^3.4.8 (+32 more)

### Community 20 - "google.ts"
Cohesion: 0.09
Nodes (34): GET(), encryptToken(), hasGoogle, officeAgentConflict(), refresh(), retryCalendarSyncAction(), saveAppointmentAction(), setAppointmentStatusAction() (+26 more)

### Community 21 - "env.ts"
Cohesion: 0.16
Nodes (11): GET(), SCOPES, POST(), dynamic, metadata, env, hasInternalJobsSecret, hasMeta (+3 more)

### Community 22 - "importer.ts"
Cohesion: 0.10
Nodes (24): GET(), APP_DESCRIPTION, APP_NAME, CAIRO_TIMEZONE, DEFAULT_USER_ID, MAX_INVENTORY_FILE_BYTES, MAX_INVENTORY_ROWS, ORGANIZATION_ID (+16 more)

### Community 23 - "session.ts"
Cohesion: 0.11
Nodes (17): csvCell(), GET(), FailureCode, GET(), fail(), finish(), OAuthFailure, shortReason() (+9 more)

### Community 24 - "d1-store.ts"
Cohesion: 0.18
Nodes (19): GET(), applyRecordRows(), ARRAY_COLLECTIONS, buildRecordRows(), cloudflareContextSymbol, D1Row, diffRecordRows(), getD1() (+11 more)

### Community 25 - "internal.ts"
Cohesion: 0.18
Nodes (16): dynamic, POST(), dynamic, POST(), dynamic, POST(), dynamic, POST() (+8 more)

### Community 26 - "ArtifactsRepo"
Cohesion: 0.07
Nodes (6): ArtifactsRepo, Disposable, HyperdriveDynamic, RealtimeKitMeeting, SqlStorageCursor, WorkflowInstanceSubscription

### Community 27 - "seed.ts"
Cohesion: 0.11
Nodes (19): main(), AgentReportRow, buildAgentReport(), median(), appointments, atOffset(), contacts, conversations (+11 more)

### Community 28 - "db/types.ts"
Cohesion: 0.07
Nodes (32): groupLeadStages(), leadStages, CAPI_STAGE_NAMES, argument(), main(), AiMode, AppNotification, AppointmentStatus (+24 more)

### Community 29 - "context.ts"
Cohesion: 0.12
Nodes (26): keywordKnowledgeScore(), normalizeKnowledgeText(), relevantKnowledge(), buildHistory(), buildReplyContext(), ConversationHistoryItem, Embedder, HISTORY_CHAR_LIMIT (+18 more)

### Community 30 - "translate.ts"
Cohesion: 0.16
Nodes (18): t(), english, isReactNodeLike(), localizedProps, localizeReactNode(), phrases, productEnglish, applyPhrases() (+10 more)

### Community 32 - "scripts"
Cohesion: 0.10
Nodes (21): scripts, build, build:next, cf:build, cf-typegen, d1:migrate:local, d1:migrate:remote, db:generate (+13 more)

### Community 33 - "vitest"
Cohesion: 0.17
Nodes (15): vitest, ACCESS_DENIED_MESSAGE, AssignmentRecord, canAccessAppointment(), canAccessConversation(), canAccessLead(), canAccessNotification(), hasGlobalLeadAccess() (+7 more)

### Community 34 - "TransformStream"
Cohesion: 0.10
Nodes (7): CompressionStream, DecompressionStream, FixedLengthStream, IdentityTransformStream, TextDecoderStream, TextEncoderStream, TransformStream

### Community 36 - "smoke-assignment.mjs"
Cohesion: 0.31
Nodes (11): clickUntil(), confirmAssignment(), failed, inboxCount(), login(), openPage(), readStore(), results (+3 more)

### Community 37 - "workers-model.ts"
Cohesion: 0.15
Nodes (19): extractionSchema, extractLaunchExcerpt(), Field, fields, launchExcerpts(), prepareLaunchPdf(), valueSchema, activeModelName() (+11 more)

### Community 38 - "leadgen.ts"
Cohesion: 0.15
Nodes (14): dynamic, POST(), ProcessBody, markWebhookProcessed(), fetchLeadFields(), LeadgenBody, LeadgenChangeValue, LeadgenIngestResult (+6 more)

### Community 39 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 40 - "settings-workspace.tsx"
Cohesion: 0.13
Nodes (23): useI18n(), fieldLabels, InventoryWorkspace(), commitImport(), saveListing(), uploadImport(), AppShell(), handleLogout() (+15 more)

### Community 48 - "meta/route.ts"
Cohesion: 0.20
Nodes (13): POST(), detectMetaPlatform(), metaAppSecretFor(), verifyMetaSignature(), MetaBody, MetaChangeValue, normalizeMetaPayload(), normalizePage() (+5 more)

### Community 49 - "meta/callback/route.ts"
Cohesion: 0.27
Nodes (10): FailureCode, GET(), fail(), finish(), graph(), GraphError, graphUrl(), Page (+2 more)

### Community 51 - "Body"
Cohesion: 0.15
Nodes (3): Body, Request, Response

### Community 54 - "i18n-coverage.mjs"
Cohesion: 0.15
Nodes (10): candidates, dynamicHandled, englishSrc, exts, files, mapKeys, missing, roots (+2 more)

### Community 57 - "next"
Cohesion: 0.10
Nodes (23): dynamic, LeadsPage(), metadata, LeadLabels(), decide(), assignmentFilters, LeadsWorkspace(), saveContact() (+15 more)

### Community 58 - "local-store.ts"
Cohesion: 0.40
Nodes (8): globalStore, persist(), publicState(), readLocalStore(), resetLocalProductionStore(), resetLocalStore(), transactLocal(), createProductionStore()

### Community 59 - "StoreData"
Cohesion: 0.24
Nodes (5): reminderDetail(), sendOfficeMorningReminders(), StoreData, memory, mocks

### Community 60 - "StreamError"
Cohesion: 0.18
Nodes (11): AlreadyUploadedError, BadRequestError, ForbiddenError, InternalError, InvalidURLError, MaxFileSizeError, NotFoundError, QuotaReachedError (+3 more)

### Community 61 - "automation.ts"
Cohesion: 0.21
Nodes (14): analyzeMessage(), normalizeAnalysis(), AutomationResult, explicitConfirmation(), explicitTimeQuote(), failureOutcome(), isStale(), processMessageAutomation() (+6 more)

### Community 63 - "calendar-workspace.tsx"
Cohesion: 0.15
Nodes (20): CalendarPage(), dynamic, metadata, CalendarWorkspace(), openNew(), openOffice(), save(), defaultStart() (+12 more)

### Community 64 - "capi-outbox.ts"
Cohesion: 0.25
Nodes (11): transactD1(), capiLeadStageKey(), eventTimeForLead(), hasCapiConfiguration(), hasReachableCustomerInfo(), recordCapiBusinessEvents(), enqueue(), recordLeadStageEvents() (+3 more)

### Community 68 - "ByteLengthQueuingStrategy"
Cohesion: 0.22
Nodes (3): ByteLengthQueuingStrategy, CountQueuingStrategy, QueuingStrategy

### Community 74 - "@sentry/nextjs"
Cohesion: 0.31
Nodes (3): register(), @sentry/nextjs@11.27.0, @sentry/nextjs

### Community 75 - "schemas.ts"
Cohesion: 0.24
Nodes (8): POST(), appointmentInputSchema, listingInputSchema, MessageAnalysis, messageAnalysisSchema, simulatorInputSchema, analysisSchema, StandaloneMessageAnalysis

### Community 76 - "findAppointmentConflict"
Cohesion: 0.36
Nodes (6): appointmentsOverlap(), findAppointmentConflict(), Appointment, end, start, state

### Community 89 - "overrides"
Cohesion: 0.29
Nodes (7): esbuild, overrides, @esbuild-kit/core-utils, glob, terser, unzipper, uuid

### Community 102 - "@fullcalendar/interaction"
Cohesion: 0.14
Nodes (8): ai@7.1.5, @fullcalendar/interaction@6.1.22, @opennextjs/cloudflare@1.21.0, @tanstack/react-table@^8.21.3, ai, @fullcalendar/interaction, @opennextjs/cloudflare, @tanstack/react-table

### Community 122 - "(dashboard)/layout.tsx"
Cohesion: 0.48
Nodes (4): DashboardLayout(), dynamic, RealtimeRefresh(), createSupabaseBrowserClient()

### Community 150 - "__BaseEnv_CloudflareEnv"
Cohesion: 0.67
Nodes (3): __BaseEnv_CloudflareEnv, CloudflareEnv, env

### Community 151 - "BasicImageTransformations"
Cohesion: 0.67
Nodes (3): BasicImageTransformations, RequestInitCfPropertiesImage, RequestInitCfPropertiesImageDraw

### Community 165 - "RequestInitCfPropertiesVaryHeader"
Cohesion: 0.67
Nodes (3): RequestInitCfPropertiesVaryAcceptHeader, RequestInitCfPropertiesVaryAcceptLanguageHeader, RequestInitCfPropertiesVaryHeader

### Community 219 - "@playwright/test"
Cohesion: 0.29
Nodes (3): @playwright/test@1.66.0, @playwright/test, errors

### Community 220 - "data-deletion/route.ts"
Cohesion: 0.50
Nodes (4): dynamic, POST(), base64UrlDecodeToBuffer(), parseMetaSignedRequest()

### Community 221 - "extract-strings.mjs"
Cohesion: 0.40
Nodes (4): files, roots, values, walk()

## Knowledge Gaps
- **11 isolated node(s):** `RFC-5246`, `RFC-2253`, `RFC-9440`, `RFC-3339`, `onRequest` (+6 more)
  These have ≤1 connection - possible missing edges. (Counts symbols only; 2145 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **160 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `WorkerEntrypoint` connect `auth.ts` to `cloudflare-env.d.ts`?**
  _High betweenness centrality (0.473) - this node is a cross-community bridge._
- **What connects `RFC-5246`, `RFC-2253`, `RFC-9440` to the rest of the system?**
  _11 weakly-connected nodes found - possible missing edges._
- **Should `cloudflare-env.d.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.0020222446916076846 - nodes in this community are weakly interconnected._
- **Why does `firebaseLoginAction()` connect `auth.ts` to `repository.ts`, `transact`?**
  _High betweenness centrality (0.141) - this node is a cross-community bridge._
- **Should `collector.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.13227513227513227 - nodes in this community are weakly interconnected._
- **Should `ai-studio-workspace.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.12311265969802555 - nodes in this community are weakly interconnected._
- **Should `dependencies` be split into smaller, more focused modules?**
  _Cohesion score 0.04 - nodes in this community are weakly interconnected._