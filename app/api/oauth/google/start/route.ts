import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/server/auth/session";
import { createGoogleOAuthClient, googleScopes } from "@/server/calendar/google";
import { hasGoogle } from "@/lib/env";

export async function GET(request: NextRequest) {
  const user = await requireUser();
  if (!hasGoogle) return NextResponse.redirect(new URL("/settings?tab=integrations&error=google-config", request.url));
  const state = randomUUID();
  const url = createGoogleOAuthClient().generateAuthUrl({ access_type: "offline", prompt: "consent", scope: googleScopes, state, include_granted_scopes: true });
  const response = NextResponse.redirect(url);
  response.cookies.set("akarino-google-oauth", JSON.stringify({ state, userId: user.id }), { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", maxAge: 600, path: "/" });
  return response;
}
