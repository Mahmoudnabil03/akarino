import { NextResponse } from "next/server";
import { getD1 } from "@/server/db/d1-store";
import { getAppState } from "@/server/db/repository";

export async function GET() {
  const db = await getD1();
  const state = await getAppState();
  return NextResponse.json({
    status: "ok",
    service: "akarino-sales-agent",
    mode: "supervised",
    persistence: db ? "cloudflare-d1" : "local-json",
    revision: state.revision,
    timestamp: new Date().toISOString(),
  });
}
