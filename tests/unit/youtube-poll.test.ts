import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { StoreData } from "@/server/db/types";

const mocks = vi.hoisted(() => ({
  store: undefined as unknown as StoreData,
  getToken: vi.fn(),
  ingest: vi.fn(),
  clock: "2026-12-23T10:00:00.000Z",
}));

vi.mock("@/server/db/repository", () => ({
  readStore: async () => structuredClone(mocks.store),
  transact: async (mutation: (store: StoreData) => unknown) => mutation(mocks.store),
  now: () => mocks.clock,
}));
vi.mock("@/server/calendar/google", () => ({
  getValidGoogleAccessToken: mocks.getToken,
  isGoogleAuthFailure: (message: string) => /expired or revoked|refresh failed/i.test(message),
}));
vi.mock("@/server/conversations/ingest", () => ({
  ingestNormalizedIncoming: mocks.ingest,
}));

import { pollYouTubeComments } from "@/server/channels/youtube/poll";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function makeStore(): StoreData {
  return {
    organization: { id: "org" },
    calendarConnections: [{
      id: "conn-1",
      organizationId: "org",
      userId: "owner-1",
      provider: "google",
      accountEmail: "owner@example.com",
      calendarId: "primary",
      status: "connected",
      lastSyncAt: "2026-12-23T09:00:00.000Z",
    }],
    channels: [{
      id: "channel-yt",
      organizationId: "org",
      provider: "youtube",
      accountName: "Akarino",
      status: "connected",
      capabilities: [],
      detail: "",
      lastSyncAt: "2026-12-23T09:00:00.000Z",
    }],
    secrets: { meta: {}, google: { "owner-1": { encryptedRefreshToken: "x" } }, webhookEvents: [] },
  } as unknown as StoreData;
}

beforeEach(() => {
  mocks.store = makeStore();
  mocks.getToken.mockReset().mockResolvedValue("yt-token");
  mocks.ingest.mockReset().mockResolvedValue({ duplicate: false });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("YouTube comment polling", () => {
  it("paginates comment threads, skips the channel's own comments, and maps the channel to the connection", async () => {
    const commentCalls: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/channels?")) return jsonResponse({ items: [{ id: "chan-1" }] });
      if (url.includes("/commentThreads?")) {
        commentCalls.push(url);
        if (!url.includes("pageToken=p2")) {
          return jsonResponse({
            nextPageToken: "p2",
            items: [
              { snippet: { topLevelComment: { id: "own-1", snippet: { authorChannelId: { value: "chan-1" }, textOriginal: "reply from channel", publishedAt: "2026-12-23T09:05:00Z" } } } },
              { snippet: { topLevelComment: { id: "c1", snippet: { authorDisplayName: "Mona", authorChannelId: { value: "user-1" }, textOriginal: "السعر كام؟", publishedAt: "2026-12-23T09:06:00Z" } } } },
            ],
          });
        }
        return jsonResponse({
          items: [
            { snippet: { topLevelComment: { id: "c2", snippet: { authorDisplayName: "Omar", authorChannelId: "user-2", textOriginal: "متاح معاينة؟", publishedAt: "2026-12-23T09:07:00Z" } } } },
          ],
        });
      }
      throw new Error(`Unexpected fetch ${url}`);
    }));

    const result = await pollYouTubeComments();
    expect(result).toEqual({ polled: 2, ingested: 2, errors: [] });
    expect(commentCalls).toHaveLength(2);
    expect(commentCalls[1]).toContain("pageToken=p2");
    expect(mocks.ingest).toHaveBeenCalledTimes(2);
    const ingested = mocks.ingest.mock.calls.map((call) => call[0] as { eventId: string; externalAccountId: string; type: string });
    expect(ingested.map((event) => event.eventId)).toEqual(["c1", "c2"]);
    expect(ingested[0]).toMatchObject({ externalAccountId: "chan-1", type: "comment" });
    expect(mocks.store.calendarConnections[0].youtubeChannelId).toBe("chan-1");
    expect(mocks.store.calendarConnections[0].lastSyncAt).toBe("2026-12-23T10:00:00.000Z");
    expect(mocks.store.channels[0].lastSyncAt).toBe("2026-12-23T10:00:00.000Z");
  });

  it("marks the connection expired when YouTube rejects its token and flags the channel for reconnection", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ error: { message: "Unauthorized" } }, 401)));
    const result = await pollYouTubeComments();
    expect(result.errors).toContain("Unauthorized");
    expect(mocks.store.calendarConnections[0].status).toBe("expired");
    expect(mocks.store.channels[0].status).toBe("attention");
    expect(mocks.store.channels[0].detail).toContain("YouTube");
  });

  it("marks the connection expired when token refresh fails", async () => {
    mocks.getToken.mockRejectedValueOnce(new Error("Google token refresh failed (400)"));
    const result = await pollYouTubeComments();
    expect(result.errors).toContain("Google token refresh failed (400)");
    expect(mocks.store.calendarConnections[0].status).toBe("expired");
  });
});
