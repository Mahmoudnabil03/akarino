import { NextResponse } from "next/server";
import { getD1 } from "@/server/db/d1-store";

export const dynamic = "force-dynamic";

// Public liveness probe for uptime monitoring: no session required and no customer data.
// The direct D1 round-trip makes a broken database binding surface as "degraded" (503)
// instead of a misleading "ok". Authenticated callers can still use the app state APIs.
export async function GET() {
  const db = await getD1();
  let databaseOk = true;
  if (db) {
    try {
      await db.prepare("SELECT 1 AS ok").first();
    } catch {
      databaseOk = false;
    }
  }
  return NextResponse.json(
    {
      status: databaseOk ? "ok" : "degraded",
      service: "akarino-sales-agent",
      mode: "supervised",
      persistence: db ? "cloudflare-d1" : "local-json",
      databaseOk,
      timestamp: new Date().toISOString(),
    },
    { status: databaseOk ? 200 : 503 },
  );
}