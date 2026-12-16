import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { env, hasMeta } from "@/lib/env";
import { requireUser } from "@/server/auth/session";

export async function GET(request: NextRequest) {
  const user = await requireUser(["admin"]);
  if (!hasMeta) return NextResponse.redirect(new URL("/settings?tab=integrations&error=meta-config", request.url));
  const provider = request.nextUrl.searchParams.get("provider") === "instagram" ? "instagram" : "messenger";
  const state = randomUUID();
  const params = new URLSearchParams({ client_id: env.metaAppId, redirect_uri: `${env.appUrl}/api/oauth/meta/callback`, state, scope: ["pages_manage_metadata", "pages_messaging", "pages_read_engagement", "instagram_manage_messages", "instagram_manage_comments"].join(",") });
  const response = NextResponse.redirect(`https://www.facebook.com/${env.metaGraphVersion}/dialog/oauth?${params}`);
  response.cookies.set("akarino-meta-oauth", JSON.stringify({ state, userId: user.id, provider }), { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", maxAge: 600, path: "/" });
  return response;
}
