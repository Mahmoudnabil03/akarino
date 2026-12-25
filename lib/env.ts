const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

export const env = {
  appUrl,
  isDemo: process.env.DEMO_MODE !== "false",
  demoPassword: process.env.DEMO_PASSWORD || "demo1234",
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL || "",
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "",
  supabaseServiceKey: process.env.SUPABASE_SERVICE_ROLE_KEY || "",
  databaseUrl: process.env.DATABASE_URL || "",
  // The live reply model runs through the Cloudflare Workers AI binding (server/ai/workers-model.ts),
  // which reads AI_MODEL from the environment directly; there is no external OpenAI path.
  metaAppId: process.env.META_APP_ID || "",
  metaAppSecret: process.env.META_APP_SECRET || "",
  metaLoginConfigId: process.env.META_LOGIN_CONFIG_ID || "",
  // Shared webhook verify token for WhatsApp + Messenger + Instagram. META_VERIFY_TOKEN is
  // canonical; META_WEBHOOK_VERIFY_TOKEN is kept as a backward-compatible fallback.
  metaVerifyToken: process.env.META_VERIFY_TOKEN || process.env.META_WEBHOOK_VERIFY_TOKEN || "",
  // Optional separate app secret when Instagram runs under its own Meta app; otherwise Instagram reuses META_APP_SECRET.
  instagramAppSecret: process.env.INSTAGRAM_APP_SECRET || "",
  metaGraphVersion: process.env.META_GRAPH_VERSION || "v24.0",
  // Meta CRM Conversions API (Conversion Leads). The dataset/pixel id is public config; the
  // access token is generated in Events Manager and stored as an encrypted Worker secret.
  metaCapiDatasetId: process.env.META_DATASET_ID || "",
  metaCapiAccessToken: process.env.META_CAPI_ACCESS_TOKEN || "",
  metaCapiApiVersion: process.env.META_CAPI_API_VERSION || "v27.0",
  metaCapiLeadEventSource: process.env.META_CAPI_LEAD_EVENT_SOURCE || "Akarino",
  // When set, outgoing events are tagged as test events in Events Manager Test Events.
  metaCapiTestEventCode: process.env.META_CAPI_TEST_EVENT_CODE || "",
  googleClientId: process.env.GOOGLE_CLIENT_ID || "",
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
  googleRedirect: process.env.GOOGLE_OAUTH_REDIRECT_URI || `${appUrl.replace(/\/$/, "")}/api/oauth/google/callback`,
  googleCalendarId: process.env.GOOGLE_CALENDAR_ID || "primary",
  tokenEncryptionKey: process.env.TOKEN_ENCRYPTION_KEY || "",
  tiktokClientKey: process.env.TIKTOK_CLIENT_KEY || "",
  tiktokClientSecret: process.env.TIKTOK_CLIENT_SECRET || "",
  tiktokWebhookSecret: process.env.TIKTOK_WEBHOOK_SECRET || "",
  tiktokEnabled: process.env.FEATURE_TIKTOK === "true",
  cronSecret: process.env.YOUTUBE_POLL_CRON_SECRET || "",
  internalJobsSecret: process.env.INTERNAL_JOBS_SECRET || "",
  productionAdminName: process.env.PRODUCTION_ADMIN_NAME || "",
  productionAdminEmail: process.env.PRODUCTION_ADMIN_EMAIL || "",
  organizationName: process.env.ORGANIZATION_NAME || "",
  organizationPhone: process.env.ORGANIZATION_PHONE || "",
  organizationEmail: process.env.ORGANIZATION_EMAIL || "",
  retentionJobEnabled: process.env.RETENTION_JOB_ENABLED === "true",
  // Learning-loop feature flags. Semantic retrieval and live-model evaluation can be disabled
  // independently; both also require a Workers AI binding at runtime and fall back safely.
  aiSemanticRetrieval: process.env.AI_SEMANTIC_RETRIEVAL !== "false",
  aiLiveEvaluation: process.env.AI_LIVE_EVALUATION !== "false",
  firebaseApiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "",
  firebaseAuthDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "",
  firebaseProjectId: process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "",
  adminSetupCode: process.env.ADMIN_SETUP_CODE || "",
};

// Server-side verification only needs the project ID (issuer/audience); the public web
// API key is used by the browser SDK, not by the Worker.
export const hasFirebaseAuth = Boolean(env.firebaseProjectId);
// Optional Supabase Postgres/Realtime path; not required for Firebase auth or Cloudflare D1.
export const hasSupabase = Boolean(env.supabaseUrl && env.supabaseAnonKey && env.databaseUrl);
export const hasMeta = Boolean(env.metaAppId && env.metaAppSecret && env.metaVerifyToken);
export const hasGoogle = Boolean(env.googleClientId && env.googleClientSecret && env.tokenEncryptionKey);
export const hasInternalJobsSecret = Boolean(env.internalJobsSecret);
export const hasMetaCapi = Boolean(env.metaCapiDatasetId && env.metaCapiAccessToken);
