import "server-only";
import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { env, hasInternalJobsSecret } from "@/lib/env";

export function isInternalAuthorized(request: NextRequest): boolean {
  const provided = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") || "";
  const expected = env.internalJobsSecret || env.cronSecret;
  if (!hasInternalJobsSecret || !provided || !expected) return false;
  const providedBuffer = Buffer.from(provided);
  const expectedBuffer = Buffer.from(expected);
  return providedBuffer.length === expectedBuffer.length && timingSafeEqual(providedBuffer, expectedBuffer);
}

export function internalUnauthorized(): NextResponse {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}
