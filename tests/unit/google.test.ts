import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { StoreData } from "@/server/db/types";
import { createSeedState } from "@/server/db/seed";

const mocks = vi.hoisted(() => ({
  env: {
    googleClientId: "client-id",
    googleClientSecret: "client-secret",
    googleRedirect: "https://akarino.example/api/oauth/google/callback",
    googleCalendarId: "primary",
    tokenEncryptionKey: Buffer.alloc(32, 7).toString("base64"),
  },
  store: undefined as unknown as StoreData,
}));

vi.mock("@/lib/env", () => ({ env: mocks.env, hasGoogle: true }));
vi.mock("@/server/db/repository", () => ({
  readStore: async () => structuredClone(mocks.store),
  transact: async (mutation: (store: StoreData) => unknown) => mutation(mocks.store),
  now: () => "2026-12-23T10:00:00.000Z",
}));

import { encryptToken } from "@/lib/encryption/token";
import {
  buildGoogleAppointmentEvent,
  createGoogleOAuthClient,
  GOOGLE_VIEWING_REMINDER_MINUTES,
  isGoogleAuthFailure,
  selectYouTubeAccountUserId,
  synchronizeGoogleAppointment,
} from "@/server/calendar/google";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function makeStore(): StoreData {
  const store = createSeedState();
  const orgId = store.organization.id;
  store.appointments = [{
    id: "apt-google",
    organizationId: orgId,
    contactId: store.contacts[0].id,
    listingId: store.listings[0].id,
    agentId: "agent-1",
    start: "2026-12-24T10:00:00.000Z",
    end: "2026-12-24T10:45:00.000Z",
    timezone: "Africa/Cairo",
    status: "confirmed",
    syncStatus: "pending",
    createdAt: "2026-12-23T09:00:00.000Z",
    updatedAt: "2026-12-23T09:00:00.000Z",
  }];
  store.calendarConnections = [{
    id: "conn-1",
    organizationId: orgId,
    userId: "agent-1",
    provider: "google",
    accountEmail: "agent@example.com",
    calendarId: "primary",
    status: "connected",
    lastSyncAt: "2026-12-23T09:00:00.000Z",
  }];
  store.secrets.google = { "agent-1": { encryptedRefreshToken: encryptToken("refresh-token") } };
  return store;
}

function mockGoogleFetch(handler: (url: string, init?: RequestInit) => Response | Promise<Response>) {
  const mock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url === "https://oauth2.googleapis.com/token") {
      return jsonResponse({ access_token: "access-token", expires_in: 3600 });
    }
    return handler(url, init);
  });
  vi.stubGlobal("fetch", mock);
  return mock;
}

beforeEach(() => {
  mocks.store = makeStore();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Google OAuth", () => {
  it("builds an offline consent URL and computes token expiry from expires_in", async () => {
    const client = createGoogleOAuthClient();
    const url = new URL(client.generateAuthUrl({
      access_type: "offline", prompt: "consent", scope: ["openid", "email"], state: "state-1", include_granted_scopes: true,
    }));
    expect(url.searchParams.get("access_type")).toBe("offline");
    expect(url.searchParams.get("prompt")).toBe("consent");
    expect(url.searchParams.get("state")).toBe("state-1");
    expect(url.searchParams.get("redirect_uri")).toBe(mocks.env.googleRedirect);

    const fetchMock = vi.fn(async () => jsonResponse({ access_token: "access-1", refresh_token: "refresh-1", expires_in: 3600 }));
    vi.stubGlobal("fetch", fetchMock);
    const before = Date.now();
    const { tokens } = await client.getToken("code-1");
    expect(tokens.expiry_date).toBeGreaterThanOrEqual(before + 3600 * 1000 - 2000);
    expect(client.credentials.refresh_token).toBe("refresh-1");
    const [, init] = fetchMock.mock.calls[0] as unknown as [RequestInfo, RequestInit];
    expect(String(init.body)).toContain("code=code-1");
  });

  it("refreshes an expired access token while preserving the refresh token", async () => {
    const client = createGoogleOAuthClient();
    client.setCredentials({ refresh_token: "refresh-1", access_token: "old-access", expiry_date: Date.now() - 1000 });
    const fetchMock = vi.fn(async () => jsonResponse({ access_token: "new-access", expires_in: 1800 }));
    vi.stubGlobal("fetch", fetchMock);
    const before = Date.now();
    const result = await client.getAccessToken();
    expect(result.token).toBe("new-access");
    expect(client.credentials.refresh_token).toBe("refresh-1");
    expect(client.credentials.expiry_date).toBeGreaterThanOrEqual(before + 1800 * 1000 - 2000);
    const body = String((fetchMock.mock.calls[0] as unknown as [RequestInfo, RequestInit])[1].body);
    expect(body).toContain("grant_type=refresh_token");
    expect(body).toContain("refresh_token=refresh-1");
  });

  it("recognizes token revocation errors as auth failures", () => {
    expect(isGoogleAuthFailure("Token has been expired or revoked.")).toBe(true);
    expect(isGoogleAuthFailure("Google token refresh failed (400)")).toBe(true);
    expect(isGoogleAuthFailure("Quota exceeded for quota metric")).toBe(false);
  });
});

describe("Google Calendar event sync", () => {
  it("builds events with a 24-hour popup and email reminder", () => {
    expect(GOOGLE_VIEWING_REMINDER_MINUTES).toBe(1440);
    const event = buildGoogleAppointmentEvent({
      appointmentId: "apt-1", start: "2026-12-24T10:00:00.000Z", end: "2026-12-24T10:45:00.000Z",
      timezone: "Africa/Cairo", listingTitle: "Palm Residence", listingCode: "UNIT-1", contactName: "Mona",
    });
    expect(event.reminders).toEqual({
      useDefault: false,
      overrides: [{ method: "popup", minutes: 1440 }, { method: "email", minutes: 1440 }],
    });
    expect(event.extendedProperties.private.akarinoAppointmentId).toBe("apt-1");
  });

  it("creates a new event and persists the event id and sync status", async () => {
    const calls: Array<{ url: string; method?: string; body?: unknown }> = [];
    mockGoogleFetch((url, init) => {
      calls.push({ url, method: init?.method, body: init?.body ? JSON.parse(String(init.body)) : undefined });
      if (url.includes("/freeBusy")) return jsonResponse({ calendars: { primary: { busy: [] } } });
      if (url.includes("/events") && (!init?.method || init.method === "GET")) return jsonResponse({ items: [] });
      if (url.includes("/events") && init?.method === "POST") return jsonResponse({ id: "evt-new" });
      throw new Error(`Unexpected Google request ${init?.method} ${url}`);
    });

    const result = await synchronizeGoogleAppointment("apt-google");
    expect(result.synced).toBe(true);
    expect(mocks.store.appointments[0].googleEventId).toBe("evt-new");
    expect(mocks.store.appointments[0].syncStatus).toBe("synced");

    const insert = calls.find((call) => call.method === "POST" && call.url.includes("/events"));
    expect(insert).toBeTruthy();
    const body = insert?.body as { reminders?: unknown; extendedProperties?: { private?: { akarinoAppointmentId?: string } } };
    expect(body.reminders).toEqual({ useDefault: false, overrides: [{ method: "popup", minutes: 1440 }, { method: "email", minutes: 1440 }] });
    expect(body.extendedProperties?.private?.akarinoAppointmentId).toBe("apt-google");
  });

  it("patches an existing event with the reminder override", async () => {
    mocks.store.appointments[0].googleEventId = "evt-existing";
    mocks.store.appointments[0].syncStatus = "synced";
    const calls: Array<{ url: string; method?: string; body?: unknown }> = [];
    mockGoogleFetch((url, init) => {
      calls.push({ url, method: init?.method, body: init?.body ? JSON.parse(String(init.body)) : undefined });
      if (url.includes("/freeBusy")) return jsonResponse({ calendars: { primary: { busy: [] } } });
      if (url.includes("/events/evt-existing") && init?.method === "PATCH") return jsonResponse({ id: "evt-existing" });
      throw new Error(`Unexpected Google request ${init?.method} ${url}`);
    });

    const result = await synchronizeGoogleAppointment("apt-google");
    expect(result.synced).toBe(true);
    const patch = calls.find((call) => call.method === "PATCH");
    expect(patch?.url).toContain("/events/evt-existing");
    expect((patch?.body as { reminders?: unknown }).reminders).toEqual({
      useDefault: false,
      overrides: [{ method: "popup", minutes: 1440 }, { method: "email", minutes: 1440 }],
    });
  });

  it("re-creates an event when a patch returns 404 after a calendar change", async () => {
    mocks.store.appointments[0].googleEventId = "evt-old-calendar";
    const calls: string[] = [];
    mockGoogleFetch((url, init) => {
      calls.push(`${init?.method || "GET"} ${url}`);
      if (url.includes("/freeBusy")) return jsonResponse({ calendars: { primary: { busy: [] } } });
      if (url.includes("/events/evt-old-calendar") && init?.method === "PATCH") return jsonResponse({ error: { message: "Not Found" } }, 404);
      if (url.includes("/events?") || (url.includes("/events") && init?.method === "GET")) return jsonResponse({ items: [] });
      if (url.includes("/events") && init?.method === "POST") return jsonResponse({ id: "evt-recreated" });
      throw new Error(`Unexpected Google request ${init?.method} ${url}`);
    });

    const result = await synchronizeGoogleAppointment("apt-google");
    expect(result.synced).toBe(true);
    expect(mocks.store.appointments[0].googleEventId).toBe("evt-recreated");
    expect(calls.some((call) => call.startsWith("POST "))).toBe(true);
  });

  it("marks a conflict and does not insert when Google free/busy has another event", async () => {
    let inserted = false;
    mockGoogleFetch((url, init) => {
      if (url.includes("/freeBusy")) {
        return jsonResponse({ calendars: { primary: { busy: [{ start: "2026-12-24T10:15:00.000Z", end: "2026-12-24T10:30:00.000Z" }] } } });
      }
      if (init?.method === "POST") inserted = true;
      return jsonResponse({});
    });

    const result = await synchronizeGoogleAppointment("apt-google");
    expect(result.synced).toBe(false);
    expect(inserted).toBe(false);
    expect(mocks.store.appointments[0].syncStatus).toBe("conflict");
  });

  it("deletes the Google event on cancellation and marks the connection expired on auth failure", async () => {
    mocks.store.appointments[0].status = "cancelled";
    mocks.store.appointments[0].googleEventId = "evt-cancel";
    const deleteCalls: string[] = [];
    mockGoogleFetch((url, init) => {
      if (init?.method === "DELETE") { deleteCalls.push(url); return new Response(null, { status: 204 }); }
      throw new Error(`Unexpected ${init?.method} ${url}`);
    });
    const cancelled = await synchronizeGoogleAppointment("apt-google");
    expect(cancelled.synced).toBe(true);
    expect(deleteCalls[0]).toContain("/events/evt-cancel");
    expect(mocks.store.appointments[0].googleEventId).toBeUndefined();

    mocks.store.appointments[0].status = "confirmed";
    mocks.store.secrets.google["agent-1"] = { encryptedRefreshToken: encryptToken("refresh-token") };
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ error: { message: "Token has been expired or revoked." } }, 400)));
    const failed = await synchronizeGoogleAppointment("apt-google");
    expect(failed.synced).toBe(false);
    expect(mocks.store.calendarConnections[0].status).toBe("expired");
  });
});

describe("YouTube account routing", () => {
  it("prefers the account mapped to the comment's channel, then the reviewer, then any connected account", () => {
    mocks.store.calendarConnections = [
      { id: "c1", organizationId: "org", userId: "owner-a", provider: "google", accountEmail: "a@example.com", calendarId: "primary", status: "connected", youtubeChannelId: "chan-a", lastSyncAt: "2026-12-23T09:00:00.000Z" },
      { id: "c2", organizationId: "org", userId: "owner-b", provider: "google", accountEmail: "b@example.com", calendarId: "primary", status: "connected", youtubeChannelId: "chan-b", lastSyncAt: "2026-12-23T10:00:00.000Z" },
      { id: "c3", organizationId: "org", userId: "expired", provider: "google", accountEmail: "c@example.com", calendarId: "primary", status: "expired", youtubeChannelId: "chan-c" },
    ];
    mocks.store.secrets.google = {
      "owner-a": { encryptedRefreshToken: encryptToken("refresh-a") },
      "owner-b": { encryptedRefreshToken: encryptToken("refresh-b") },
      "expired": { encryptedRefreshToken: encryptToken("refresh-c") },
    };
    expect(selectYouTubeAccountUserId(mocks.store, "chan-a", "owner-b")).toBe("owner-a");
    expect(selectYouTubeAccountUserId(mocks.store, "unknown-channel", "owner-a")).toBe("owner-a");
    expect(selectYouTubeAccountUserId(mocks.store, "unknown-channel", "someone-else")).toBe("owner-b");
    expect(selectYouTubeAccountUserId(mocks.store, "chan-c", "owner-a")).toBe("owner-a");

    mocks.store.secrets.google = {};
    expect(selectYouTubeAccountUserId(mocks.store, "chan-a", "owner-a")).toBeUndefined();
  });
});
