import { NextResponse } from "next/server";
import { getAppState } from "@/server/db/repository";

export async function GET() {
  const state = await getAppState();
  return NextResponse.json({ status: "ok", service: "akarino-sales-agent", mode: "supervised", revision: state.revision, timestamp: new Date().toISOString() });
}
