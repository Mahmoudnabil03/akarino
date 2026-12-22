import { NextResponse } from "next/server";
import { getD1 } from "@/server/db/d1-store";
import { getAppState } from "@/server/db/repository";
import { requireUser } from "@/server/auth/session";

export async function GET() {
  const user = await requireUser();
  const db = await getD1();
  const state = await getAppState(user);
  return NextResponse.json({
    status: "ok",
    service: "akarino-sales-agent",
    mode: "supervised",
    persistence: db ? "cloudflare-d1" : "local-json",
    revision: state.revision,
    timestamp: new Date().toISOString(),
  });
}
