export const env = {
  appUrl: process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
  isDemo: process.env.DEMO_MODE !== "false",
  demoPassword: process.env.DEMO_PASSWORD || "demo1234",
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL || "",
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "",
  supabaseServiceKey: process.env.SUPABASE_SERVICE_ROLE_KEY || "",
  databaseUrl: process.env.DATABASE_URL || "",
  openAiKey: process.env.OPENAI_API_KEY || "",
  aiModel: process.env.AI_MODEL || "gpt-4.1-mini",
  metaAppId: process.env.META_APP_ID || "",
  metaAppSecret: process.env.META_APP_SECRET || "",
  metaVerifyToken: process.env.META_WEBHOOK_VERIFY_TOKEN || "",
  metaGraphVersion: process.env.META_GRAPH_VERSION || "v24.0",
  googleClientId: process.env.GOOGLE_CLIENT_ID || "",
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
  googleRedirect: process.env.GOOGLE_OAUTH_REDIRECT_URI || "http://localhost:3000/api/oauth/google/callback",
  tokenEncryptionKey: process.env.TOKEN_ENCRYPTION_KEY || "",
  tiktokClientKey: process.env.TIKTOK_CLIENT_KEY || "",
  tiktokClientSecret: process.env.TIKTOK_CLIENT_SECRET || "",
  tiktokWebhookSecret: process.env.TIKTOK_WEBHOOK_SECRET || "",
  tiktokEnabled: process.env.FEATURE_TIKTOK === "true",
  cronSecret: process.env.YOUTUBE_POLL_CRON_SECRET || "",
};

export const hasSupabase = Boolean(env.supabaseUrl && env.supabaseAnonKey && env.databaseUrl);
export const hasMeta = Boolean(env.metaAppId && env.metaAppSecret && env.metaVerifyToken);
export const hasGoogle = Boolean(env.googleClientId && env.googleClientSecret && env.tokenEncryptionKey);
