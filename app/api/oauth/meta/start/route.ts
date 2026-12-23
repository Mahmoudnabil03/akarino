import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { env, hasMeta } from "@/lib/env";
import { requireUser } from "@/server/auth/session";

// Permissions needed to read Pages, send Messenger/Instagram DMs, manage comments and retrieve
// Instant Form (leadgen) lead data for the CRM Conversions API flow.
const SCOPES = [
  "pages_show_list",
  "pages_read_engagement",
  "pages_manage_metadata",
  "pages_messaging",
  "leads_retrieval",
  "instagram_basic",
  "instagram_manage_messages",
  "instagram_manage_comments",
];

export async function GET(request: NextRequest) {
  const user = await requireUser(["admin"]);
  if (!hasMeta) return NextResponse.redirect(new URL("/settings?tab=integrations&error=meta-config", request.url));
  const provider = request.nextUrl.searchParams.get("provider") === "instagram" ? "instagram" : "messenger";
  // `mode=scopes` skips the Facebook Login for Business `config_id` and asks for explicit
  // permissions. It is the recovery path when a dashboard configuration omits pages_show_list.
  const mode = request.nextUrl.searchParams.get("mode") === "scopes" ? "scopes" : "business";
  const state = randomUUID();
  const redirectUri = `${env.appUrl.replace(/\/$/, "")}/api/oauth/meta/callback`;
  const useConfig = Boolean(env.metaLoginConfigId) && mode !== "scopes";
  const params = useConfig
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
        scope: SCOPES.join(","),
      });
  const response = NextResponse.redirect(`https://www.facebook.com/${env.metaGraphVersion}/dialog/oauth?${params}`);
  response.cookies.set("akarino-meta-oauth", JSON.stringify({ state, userId: user.id, provider, mode }), { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", maxAge: 600, path: "/" });
  return response;
}
