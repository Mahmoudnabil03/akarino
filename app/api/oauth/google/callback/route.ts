import { NextRequest, NextResponse } from "next/server";
import { createGoogleOAuthClient } from "@/server/calendar/google";
import { encryptToken } from "@/lib/encryption/token";
import { audit, id, now, transact } from "@/server/db/repository";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code"); const state = request.nextUrl.searchParams.get("state");
  const cookie = request.cookies.get("akarino-google-oauth")?.value;
  const settingsUrl = new URL("/settings?tab=integrations", request.url);
  if (!code || !state || !cookie) return NextResponse.redirect(new URL("/settings?tab=integrations&error=google-state", request.url));
  try {
    const saved = JSON.parse(cookie) as { state: string; userId: string };
    if (saved.state !== state) throw new Error("OAuth state mismatch");
    const client = createGoogleOAuthClient();
    const { tokens } = await client.getToken(code);
    client.setCredentials(tokens);
    if (!tokens.access_token) throw new Error("Google access token missing");
    const profileResponse = await fetch("https://openidconnect.googleapis.com/v1/userinfo", { headers: { Authorization: `Bearer ${tokens.access_token}` }, signal: AbortSignal.timeout(12_000) });
    if (!profileResponse.ok) throw new Error("Google profile request failed");
    const profile = { data: await profileResponse.json() as { email?: string } };
    await transact((store) => {
      const existing = store.secrets.google[saved.userId];
      const refreshToken = tokens.refresh_token || (existing ? "[existing]" : "");
      if (!refreshToken) throw new Error("لم يُرجع Google رمز تحديث. ألغِ الوصول من حساب Google ثم أعد الربط.");
      store.secrets.google[saved.userId] = {
        encryptedRefreshToken: tokens.refresh_token ? encryptToken(tokens.refresh_token) : existing.encryptedRefreshToken,
        encryptedAccessToken: tokens.access_token ? encryptToken(tokens.access_token) : existing?.encryptedAccessToken, expiryDate: tokens.expiry_date || undefined,
      };
      const current = store.calendarConnections.find((item) => item.userId === saved.userId && item.provider === "google");
      if (current) { current.status = "connected"; current.accountEmail = profile.data.email || current.accountEmail; current.lastSyncAt = now(); }
      else store.calendarConnections.push({ id: id("calendar"), organizationId: store.organization.id, userId: saved.userId, provider: "google", accountEmail: profile.data.email || "Google account", calendarId: "primary", status: "connected", lastSyncAt: now() });
      const youtube = store.channels.find((item) => item.provider === "youtube");
      if (youtube) { youtube.status = "connected"; youtube.accountName = profile.data.email || youtube.accountName; youtube.lastSyncAt = now(); youtube.detail = "تم ربط Google. ستُقرأ تعليقات القناة المصرّح بها عبر المهمة المجدولة."; }
      audit(store, { actorId: saved.userId, action: "google.connected", entityType: "calendar_connection", entityId: current?.id || saved.userId, metadata: { email: profile.data.email || "" } });
    });
    settingsUrl.searchParams.set("connected", "google");
  } catch { settingsUrl.searchParams.set("error", "google-callback"); }
  const response = NextResponse.redirect(settingsUrl); response.cookies.delete("akarino-google-oauth"); return response;
}
