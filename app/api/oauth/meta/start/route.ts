import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { env, hasMeta } from "@/lib/env";
import { requireUser } from "@/server/auth/session";

export async function GET(request: NextRequest) {
  const user = await requireUser(["admin"]);
  if (!hasMeta) return NextResponse.redirect(new URL("/settings?tab=integrations&error=meta-config", request.url));
  const provider = request.nextUrl.searchParams.get("provider") === "instagram" ? "instagram" : "messenger";
  const state = randomUUID();
  const redirectUri = `${env.appUrl.replace(/\/$/, "")}/api/oauth/meta/callback`;
  // Facebook Login for Business uses a pre-configured `config_id` (permissions are defined in the
  // Meta dashboard configuration). Fall back to explicit `scope` when no config_id is set.
  const params = env.metaLoginConfigId
    ? new URLSearchParams({
        client_id: env.metaAppId,
        config_id: env.metaLoginConfigId,
        override_default_response_type: "true",
        redirect_uri: redirectUri,
        response_type: "code",
        state,
      })
    : new URLSearchParams({
        client_id: env.metaAppId,
        redirect_uri: redirectUri,
        response_type: "code",
        state,
        scope: ["pages_manage_metadata", "pages_messaging", "pages_read_engagement", "instagram_manage_messages", "instagram_manage_comments"].join(","),
      });
  const response = NextResponse.redirect(`https://www.facebook.com/${env.metaGraphVersion}/dialog/oauth?${params}`);
  response.cookies.set("akarino-meta-oauth", JSON.stringify({ state, userId: user.id, provider }), { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", maxAge: 600, path: "/" });
  return response;
}
