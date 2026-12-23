import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import type { StoreData } from "@/server/db/types";

const mocks = vi.hoisted(() => ({
  env: {
    googleClientId: "client-id",
    googleClientSecret: "client-secret",
    googleRedirect: "https://akarino.example/api/oauth/google/callback",
    googleCalendarId: "primary",
    tokenEncryptionKey: Buffer.alloc(32, 9).toString("base64"),
  },
  store: undefined as unknown as StoreData,
  user: null as { id: string; role: string } | null,
  getToken: vi.fn(),
  sync: vi.fn(),
}));

vi.mock("@/lib/env", () => ({ env: mocks.env, hasGoogle: true }));
vi.mock("@/server/auth/session", () => ({ getCurrentUser: async () => mocks.user }));
vi.mock("@/server/calendar/google", () => ({
  createGoogleOAuthClient: () => ({ getToken: mocks.getToken }),
  synchronizeGoogleAppointmentsForUser: mocks.sync,
}));
vi.mock("@/server/db/repository", () => ({
  readStore: async () => structuredClone(mocks.store),
  transact: async (mutation: (store: StoreData) => unknown) => mutation(mocks.store),
  audit: (store: StoreData, entry: Record<string, unknown>) => {
    store.auditLogs.unshift({ id: `audit-${store.auditLogs.length + 1}`, organizationId: "org", createdAt: "2026-12-23T10:00:00.000Z", ...entry } as StoreData["auditLogs"][number]);
  },
  id: (prefix: string) => `${prefix}-new`,
  now: () => "2026-12-23T10:00:00.000Z",
}));

import { decryptToken, encryptToken } from "@/lib/encryption/token";
import { GET } from "@/app/api/oauth/google/callback/route";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function makeStore(): StoreData {
  return {
    organization: { id: "org" },
    appointments: [{
      id: "apt-1", organizationId: "org", contactId: "contact", listingId: "listing", agentId: "user-1",
      start: "2026-12-24T10:00:00.000Z", end: "2026-12-24T10:45:00.000Z", timezone: "Africa/Cairo",
      status: "confirmed", syncStatus: "pending", createdAt: "2026-12-23T09:00:00.000Z", updatedAt: "2026-12-23T09:00:00.000Z",
    }],
    calendarConnections: [],
    channels: [{ id: "channel-yt", organizationId: "org", provider: "youtube", accountName: "Akarino", status: "disconnected", capabilities: [], detail: "" }],
    secrets: { meta: {}, google: {}, webhookEvents: [] },
    auditLogs: [],
  } as unknown as StoreData;
}

function callbackRequest(state = "state-1", userId = "user-1"): NextRequest {
  const cookie = encodeURIComponent(JSON.stringify({ state, userId }));
  return new NextRequest(`https://akarino.example/api/oauth/google/callback?code=code-1&state=${state}`, {
    headers: { cookie: `akarino-google-oauth=${cookie}` },
  });
}

beforeEach(() => {
  mocks.store = makeStore();
  mocks.user = { id: "user-1", role: "agent" };
  mocks.getToken.mockReset().mockResolvedValue({
    tokens: { access_token: "access-token", refresh_token: "refresh-token", expires_in: 3600 },
  });
  mocks.sync.mockReset().mockResolvedValue({ attempted: 1, synced: 1, failed: 0 });
  vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ email: "agent@example.com" })));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Google OAuth callback", () => {
  it("rejects a state mismatch and clears the state cookie", async () => {
    // Request state differs from the cookie state.
    const mismatch = new NextRequest("https://akarino.example/api/oauth/google/callback?code=code-1&state=state-2", {
      headers: { cookie: `akarino-google-oauth=${encodeURIComponent(JSON.stringify({ state: "state-1", userId: "user-1" }))}` },
    });
    const rejected = await GET(mismatch);
    const location = new URL(rejected.headers.get("location") || "");
    expect(location.searchParams.get("error")).toBe("google-state");
    expect(rejected.headers.get("set-cookie")).toContain("akarino-google-oauth=");
    expect(mocks.getToken).not.toHaveBeenCalled();
  });

  it("rejects a callback whose session user does not match the OAuth state", async () => {
    mocks.user = { id: "someone-else", role: "agent" };
    const response = await GET(callbackRequest());
    const location = new URL(response.headers.get("location") || "");
    expect(location.searchParams.get("error")).toBe("google-session");
    expect(mocks.getToken).not.toHaveBeenCalled();
    expect(mocks.store.secrets.google["user-1"]).toBeUndefined();
  });

  it("stores encrypted tokens, connects the calendar and YouTube, and syncs existing appointments", async () => {
    const response = await GET(callbackRequest());
    const location = new URL(response.headers.get("location") || "");
    expect(location.searchParams.get("connected")).toBe("google");
    expect(mocks.getToken).toHaveBeenCalledWith("code-1");
    const secret = mocks.store.secrets.google["user-1"];
    expect(secret?.encryptedRefreshToken).toBeTruthy();
    expect(decryptToken(secret!.encryptedRefreshToken)).toBe("refresh-token");
    expect(decryptToken(secret!.encryptedAccessToken!)).toBe("access-token");
    expect(secret?.expiryDate).toBeGreaterThan(Date.now() + 3500 * 1000);
    expect(mocks.store.calendarConnections[0]).toMatchObject({
      userId: "user-1", provider: "google", accountEmail: "agent@example.com", calendarId: "primary", status: "connected",
    });
    expect(mocks.store.channels[0].status).toBe("connected");
    expect(mocks.sync).toHaveBeenCalledWith("user-1");
    expect(mocks.store.auditLogs[0]).toMatchObject({ action: "google.connected", actorId: "user-1" });
  });

  it("keeps a valid stored encrypted refresh token when Google omits refresh_token on reconnect", async () => {
    const existingPayload = encryptToken("old-refresh-token");
    mocks.store.secrets.google["user-1"] = { encryptedRefreshToken: existingPayload };
    mocks.store.calendarConnections = [{
      id: "conn-existing", organizationId: "org", userId: "user-1", provider: "google",
      accountEmail: "agent@example.com", calendarId: "team-cal", status: "disconnected",
    }];
    mocks.getToken.mockResolvedValueOnce({ tokens: { access_token: "new-access", expires_in: 3600 } });

    const response = await GET(callbackRequest());
    const location = new URL(response.headers.get("location") || "");
    expect(location.searchParams.get("connected")).toBe("google");
    expect(mocks.store.secrets.google["user-1"].encryptedRefreshToken).toBe(existingPayload);
    expect(decryptToken(mocks.store.secrets.google["user-1"].encryptedRefreshToken)).toBe("old-refresh-token");
    expect(mocks.store.calendarConnections).toHaveLength(1);
    expect(mocks.store.calendarConnections[0]).toMatchObject({ id: "conn-existing", status: "connected", calendarId: "team-cal" });
    expect(mocks.sync).toHaveBeenCalledWith("user-1");
  });

  it("fails cleanly when Google returns no refresh token and none is stored", async () => {
    mocks.getToken.mockResolvedValueOnce({ tokens: { access_token: "new-access", expires_in: 3600 } });
    const response = await GET(callbackRequest());
    const location = new URL(response.headers.get("location") || "");
    expect(location.searchParams.get("error")).toBe("google-token");
    expect(mocks.store.secrets.google["user-1"]).toBeUndefined();
    expect(mocks.sync).not.toHaveBeenCalled();
    expect(mocks.store.auditLogs.some((entry) => entry.action === "google.oauth_failed")).toBe(true);
  });

  it("clears event ids and channel mapping when a different Google account reconnects", async () => {
    mocks.store.appointments[0].googleEventId = "evt-from-old-account";
    mocks.store.appointments[0].syncStatus = "synced";
    mocks.store.calendarConnections = [{
      id: "conn-existing", organizationId: "org", userId: "user-1", provider: "google",
      accountEmail: "old@example.com", calendarId: "primary", status: "connected", youtubeChannelId: "old-chan",
    }];
    const response = await GET(callbackRequest());
    expect(new URL(response.headers.get("location") || "").searchParams.get("connected")).toBe("google");
    expect(mocks.store.calendarConnections[0].youtubeChannelId).toBeUndefined();
    expect(mocks.store.calendarConnections[0].accountEmail).toBe("agent@example.com");
    expect(mocks.store.appointments[0].googleEventId).toBeUndefined();
    expect(mocks.store.appointments[0].syncStatus).toBe("pending");
  });
});
