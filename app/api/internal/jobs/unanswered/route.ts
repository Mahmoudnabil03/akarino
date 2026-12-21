import { NextRequest, NextResponse } from "next/server";
import { internalUnauthorized, isInternalAuthorized } from "@/server/auth/internal";
import { runUnansweredAlerts } from "@/server/conversations/unanswered";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  if (!isInternalAuthorized(request)) return internalUnauthorized();
  return NextResponse.json({ alertsCreated: await runUnansweredAlerts() });
}
