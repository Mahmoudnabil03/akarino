import { NextRequest, NextResponse } from "next/server";
import { env } from "@/lib/env";
import { decryptToken, encryptToken } from "@/lib/encryption/token";
import { getCurrentUser } from "@/server/auth/session";
import { createGoogleOAuthClient, synchronizeGoogleAppointmentsForUser } from "@/server/calendar/google";
import { audit, id, now, transact } from "@/server/db/repository";

type FailureCode = "google-state" | "google-session" | "google-exchange" | "google-profile" | "google-token" | "google-persist" | "google-callback";

class OAuthFailure extends Error {
  code: FailureCode;
  constructor(code: FailureCode, message: string) {
    super(message);
    this.code = code;
  }
}

// Short, printable reason text safe to echo back in the URL (no tokens, no newlines).
function shortReason(value: string | undefined, limit = 200): string {
  return (value || "").replace(/\s+/g, " ").replace(/[^\p{L}\p{N} .,:_'()\-/@#%&+]/gu, "").trim().slice(0, limit);
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state");
  const cookie = request.cookies.get("akarino-google-oauth")?.value;
  const dialogError = request.nextUrl.searchParams.get("error_description") || request.nextUrl.searchParams.get("error");
  const resultUrl = new URL("/settings?tab=integrations", request.url);

  const finish = (params: Record<string, string> = {}) => {
    for (const [key, value] of Object.entries(params)) resultUrl.searchParams.set(key, value);
    const response = NextResponse.redirect(resultUrl);
    response.cookies.delete("akarino-google-oauth");
    return response;
  };

  if (!code || !state || !cookie) return finish({ error: "google-state", reason: shortReason(dialogError || "") });

  let saved: { state: string; userId: string };
  try {
    saved = JSON.parse(cookie) as { state: string; userId: string };
  } catch {
    return finish({ error: "google-state" });
  }
  if (!saved.state || saved.state !== state || !saved.userId) return finish({ error: "google-state", reason: "OAuth state mismatch" });

  let connectionId = `calendar-google-${saved.userId}`;
  const fail = async (failureCode: FailureCode, reason: string, metadata: Record<string, unknown> = {}) => {
    console.error(`Google OAuth failed [${failureCode}]`, reason);
    try {
      await transact((store) => {
        audit(store, {
          actorId: saved.userId,
          action: "google.oauth_failed",
          entityType: "calendar_connection",
          entityId: connectionId,
          metadata: { code: failureCode, reason: shortReason(reason, 300), ...metadata },
        });
      });
    } catch { /* diagnostics must never break the redirect */ }
    return finish({ error: failureCode, reason: shortReason(reason) });
  };

  // The OAuth start cookie is bound to the user who initiated linking. Never let a callback
  // from a stale or different browser session attach tokens to another user's account.
  const sessionUser = await getCurrentUser();
  if (!sessionUser || sessionUser.id !== saved.userId) {
    return fail("google-session", sessionUser ? "OAuth session user mismatch" : "No active session");
  }

  let tokens: { access_token?: string | null; refresh_token?: string | null; expiry_date?: number | null; expires_in?: number };
  try {
    const client = createGoogleOAuthClient();
    tokens = (await client.getToken(code)).tokens;
  } catch (error) {
    return fail("google-exchange", error instanceof Error ? error.message : "Google token exchange failed");
  }
  if (!tokens.access_token) return fail("google-token", "Google access token missing");

  let email = "";
  try {
    const profileResponse = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
      signal: AbortSignal.timeout(12_000),
    });
    if (!profileResponse.ok) return fail("google-profile", `Google profile request failed (${profileResponse.status})`);
    const profile = await profileResponse.json() as { email?: string };
    email = profile.email || "";
  } catch (error) {
    return fail("google-profile", error instanceof Error ? error.message : "Google profile request failed");
  }

  try {
    await transact((store) => {
      const existing = store.secrets.google[saved.userId];
      if (!tokens.refresh_token) {
        if (!existing?.encryptedRefreshToken) {
          throw new OAuthFailure("google-token", "Google did not return a refresh token. Revoke access in Google and reconnect.");
        }
        let existingRefreshToken = "";
        try { existingRefreshToken = decryptToken(existing.encryptedRefreshToken); } catch { /* handled below */ }
        if (!existingRefreshToken) {
          throw new OAuthFailure("google-token", "Stored Google refresh token could not be read. Revoke access in Google and reconnect.");
        }
      }

      store.secrets.google[saved.userId] = {
        encryptedRefreshToken: tokens.refresh_token ? encryptToken(tokens.refresh_token) : existing.encryptedRefreshToken,
        encryptedAccessToken: tokens.access_token ? encryptToken(tokens.access_token) : undefined,
        expiryDate: tokens.expiry_date || (tokens.expires_in ? Date.now() + tokens.expires_in * 1000 : undefined),
      };

      const current = store.calendarConnections.find((item) => item.userId === saved.userId && item.provider === "google");
      const accountChanged = Boolean(current && email && current.accountEmail && current.accountEmail.toLowerCase() !== email.toLowerCase());
      if (current) {
        connectionId = current.id;
        current.status = "connected";
        current.accountEmail = email || current.accountEmail;
        current.lastSyncAt = now();
        if (accountChanged) {
          // Events created from the previous Google account must not be patched with this account's token.
          delete current.youtubeChannelId;
          store.appointments
            .filter((item) => item.agentId === saved.userId && item.googleEventId)
            .forEach((item) => {
              delete item.googleEventId;
              item.syncStatus = item.status === "cancelled" ? "synced" : "pending";
              item.syncError = undefined;
              item.updatedAt = now();
            });
        }
      } else {
        const connection = {
          id: id("calendar"),
          organizationId: store.organization.id,
          userId: saved.userId,
          provider: "google" as const,
          accountEmail: email || "Google account",
          calendarId: env.googleCalendarId || "primary",
          status: "connected" as const,
          lastSyncAt: now(),
        };
        connectionId = connection.id;
        store.calendarConnections.push(connection);
      }

      const youtube = store.channels.find((item) => item.provider === "youtube");
      if (youtube) {
        youtube.status = "connected";
        youtube.accountName = email || youtube.accountName;
        youtube.lastSyncAt = now();
        youtube.detail = "تم ربط Google. ستُقرأ تعليقات القناة المصرّح بها عبر المهمة المجدولة.";
      }
      audit(store, { actorId: saved.userId, action: "google.connected", entityType: "calendar_connection", entityId: connectionId, metadata: { email } });
    });
  } catch (error) {
    if (error instanceof OAuthFailure) return fail(error.code, error.message);
    return fail("google-persist", error instanceof Error ? error.message : "Google callback persistence failed");
  }

  try {
    await synchronizeGoogleAppointmentsForUser(saved.userId);
  } catch (error) {
    console.error("Existing appointment sync after Google connect failed", error instanceof Error ? error.message : error);
  }

  return finish({ connected: "google" });
}
