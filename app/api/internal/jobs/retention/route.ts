import { NextRequest, NextResponse } from "next/server";
import { internalUnauthorized, isInternalAuthorized } from "@/server/auth/internal";
import { env } from "@/lib/env";
import { runRetention } from "@/server/privacy/retention";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  if (!isInternalAuthorized(request)) return internalUnauthorized();
  if (!env.retentionJobEnabled) return NextResponse.json({ skipped: true, reason: "RETENTION_JOB_ENABLED is not true" });
  return NextResponse.json(await runRetention());
}
