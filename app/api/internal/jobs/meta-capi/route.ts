import { NextRequest, NextResponse } from "next/server";
import { internalUnauthorized, isInternalAuthorized } from "@/server/auth/internal";
import { flushPendingCapiEvents } from "@/server/meta/capi";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  if (!isInternalAuthorized(request)) return internalUnauthorized();
  return NextResponse.json(await flushPendingCapiEvents());
}
