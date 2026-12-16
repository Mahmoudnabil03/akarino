import "server-only";
import { createClient } from "@supabase/supabase-js";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { env } from "@/lib/env";
import * as schema from "./schema";

export function createSupabaseAdmin() {
  if (!env.supabaseUrl || !env.supabaseServiceKey) throw new Error("Supabase server configuration is incomplete.");
  return createClient(env.supabaseUrl, env.supabaseServiceKey, { auth: { autoRefreshToken: false, persistSession: false }, global: { headers: { "X-Client-Info": "akarino-server" } } });
}

export function createDatabaseConnection() {
  if (!env.databaseUrl) throw new Error("DATABASE_URL is not configured.");
  const client = postgres(env.databaseUrl, { prepare: false, max: 5, idle_timeout: 20, connect_timeout: 10 });
  return drizzle(client, { schema });
}
