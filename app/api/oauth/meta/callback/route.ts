import { NextRequest, NextResponse } from "next/server";
import { env } from "@/lib/env";
import { encryptToken } from "@/lib/encryption/token";
import { audit, now, transact } from "@/server/db/repository";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code"); const state = request.nextUrl.searchParams.get("state"); const cookie = request.cookies.get("akarino-meta-oauth")?.value;
  const resultUrl = new URL("/settings?tab=integrations", request.url);
  if (!code || !state || !cookie) return NextResponse.redirect(new URL("/settings?tab=integrations&error=meta-state", request.url));
  try {
    const saved = JSON.parse(cookie) as { state: string; userId: string; provider: "messenger" | "instagram" };
    if (saved.state !== state) throw new Error("OAuth state mismatch");
    const redirectUri = `${env.appUrl.replace(/\/$/, "")}/api/oauth/meta/callback`;
    const exchange = await fetch(`https://graph.facebook.com/${env.metaGraphVersion}/oauth/access_token?${new URLSearchParams({ client_id: env.metaAppId, client_secret: env.metaAppSecret, redirect_uri: redirectUri, code })}`);
    const shortLived = await exchange.json() as { access_token?: string; error?: { message?: string } };
    if (!shortLived.access_token) throw new Error(`Meta token exchange failed: ${shortLived.error?.message || exchange.status}`);
    // Facebook Login for Business may return a long-lived/system-user token directly where
    // fb_exchange_token is not required; fall back to the exchanged token if renewal fails.
    let activeToken = shortLived.access_token;
    let expiresAt: string | undefined;
    try {
      const longLivedResponse = await fetch(`https://graph.facebook.com/${env.metaGraphVersion}/oauth/access_token?${new URLSearchParams({ grant_type: "fb_exchange_token", client_id: env.metaAppId, client_secret: env.metaAppSecret, fb_exchange_token: shortLived.access_token })}`);
      const longLived = await longLivedResponse.json() as { access_token?: string; expires_in?: number };
      if (longLivedResponse.ok && longLived.access_token) {
        activeToken = longLived.access_token;
        expiresAt = longLived.expires_in ? new Date(Date.now() + longLived.expires_in * 1000).toISOString() : undefined;
      }
    } catch { /* keep shortLived.access_token */ }
    // Record which Facebook user authorized the connection so Meta data-deletion callbacks can
    // disconnect exactly the links that user created.
    let connectedByFbUserId: string | undefined;
    try {
      const meResponse = await fetch(`https://graph.facebook.com/${env.metaGraphVersion}/me?fields=id`, { headers: { Authorization: `Bearer ${activeToken}` }, signal: AbortSignal.timeout(10_000) });
      const me = await meResponse.json() as { id?: string };
      if (me.id) connectedByFbUserId = String(me.id);
    } catch { /* non-fatal: deletion callback simply will not match this connection */ }
    const pagesResponse = await fetch(`https://graph.facebook.com/${env.metaGraphVersion}/me/accounts?${new URLSearchParams({ fields: "id,name,access_token,instagram_business_account{id,username}", access_token: activeToken })}`);
    const pages = await pagesResponse.json() as { data?: Array<{ id: string; name: string; access_token: string; instagram_business_account?: { id: string; username?: string } }>; error?: { message?: string } };
    if (!pagesResponse.ok) throw new Error(`Meta pages lookup failed: ${pages.error?.message || pagesResponse.status}`);
    const page = saved.provider === "instagram" ? pages.data?.find((item) => item.instagram_business_account) : pages.data?.[0];
    if (!page?.access_token) throw new Error(saved.provider === "instagram" ? "No linked Instagram professional account" : "No manageable Facebook Page");
    await transact((store) => {
      const channel = store.channels.find((item) => item.provider === saved.provider);
      if (!channel) throw new Error("Channel not found");
      store.secrets.meta[channel.id] = { encryptedToken: encryptToken(page.access_token), expiresAt, connectedByFbUserId };
      channel.status = "connected"; channel.lastSyncAt = now();
      channel.accountName = saved.provider === "instagram" ? `@${page.instagram_business_account?.username || page.name}` : page.name;
      channel.detail = "تم الربط عبر OAuth. فعّل عنوان الـ webhook في لوحة Meta ثم اختبر بحساب مصرّح.";
      audit(store, { actorId: saved.userId, action: "meta.connected", entityType: "channel", entityId: channel.id, metadata: { provider: saved.provider, pageId: page.id } });
    });
    resultUrl.searchParams.set("connected", saved.provider);
  } catch (error) {
    console.error("Meta OAuth callback failed", error instanceof Error ? error.message : String(error));
    resultUrl.searchParams.set("error", "meta-callback");
  }
  const response = NextResponse.redirect(resultUrl); response.cookies.delete("akarino-meta-oauth"); return response;
}
