import { beforeEach, describe, expect, it, vi } from "vitest";
import type { StoreData } from "@/server/db/types";

const mocks = vi.hoisted(() => ({
  store: undefined as unknown as StoreData,
  user: { id: "agent-1", role: "agent" as "admin" | "manager" | "agent" },
  deleteEvents: vi.fn(),
  syncUser: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/server/auth/session", () => ({ requireUser: async () => mocks.user }));
vi.mock("@/server/calendar/google", () => ({
  deleteGoogleCalendarEvents: mocks.deleteEvents,
  synchronizeGoogleAppointmentsForUser: mocks.syncUser,
}));
vi.mock("@/server/db/repository", () => ({
  readStore: async () => structuredClone(mocks.store),
  transact: async (mutation: (store: StoreData) => unknown) => mutation(mocks.store),
  requireRecord: (record: unknown, label = "record") => {
    if (!record) throw new Error(`${label} not found`);
    return record;
  },
  audit: (store: StoreData, entry: Record<string, unknown>) => {
    store.auditLogs.unshift({ id: `audit-${store.auditLogs.length + 1}`, organizationId: "org", createdAt: "2026-12-23T10:00:00.000Z", ...entry } as StoreData["auditLogs"][number]);
  },
  id: (prefix: string) => `${prefix}-new`,
  now: () => "2026-12-23T10:00:00.000Z",
  resetDemoStore: vi.fn(),
  resetProductionStore: vi.fn(),
}));

import { disconnectGoogleAction, updateCalendarConnectionAction } from "@/server/actions/settings";

function makeStore(): StoreData {
  return {
    organization: { id: "org" },
    users: [],
    appointments: [
      { id: "apt-active", organizationId: "org", contactId: "c", listingId: "l", agentId: "agent-1", start: "2026-12-24T10:00:00.000Z", end: "2026-12-24T10:45:00.000Z", timezone: "Africa/Cairo", status: "confirmed", syncStatus: "synced", googleEventId: "evt-active", createdAt: "x", updatedAt: "x" },
      { id: "apt-done", organizationId: "org", contactId: "c", listingId: "l", agentId: "agent-1", start: "2026-12-20T10:00:00.000Z", end: "2026-12-20T10:45:00.000Z", timezone: "Africa/Cairo", status: "completed", syncStatus: "synced", googleEventId: "evt-done", createdAt: "x", updatedAt: "x" },
    ],
    calendarConnections: [
      { id: "conn-1", organizationId: "org", userId: "agent-1", provider: "google", accountEmail: "agent@example.com", calendarId: "old-cal", status: "connected", youtubeChannelId: "chan-1" },
      { id: "conn-2", organizationId: "org", userId: "agent-2", provider: "google", accountEmail: "other@example.com", calendarId: "primary", status: "connected" },
    ],
    channels: [{ id: "channel-yt", organizationId: "org", provider: "youtube", accountName: "Akarino", status: "connected", capabilities: [], detail: "" }],
    secrets: { meta: {}, google: { "agent-1": { encryptedRefreshToken: "enc-1" }, "agent-2": { encryptedRefreshToken: "enc-2" } }, webhookEvents: [] },
    auditLogs: [],
  } as unknown as StoreData;
}

beforeEach(() => {
  mocks.store = makeStore();
  mocks.user = { id: "agent-1", role: "agent" };
  mocks.deleteEvents.mockReset().mockResolvedValue(undefined);
  mocks.syncUser.mockReset().mockResolvedValue({ attempted: 1, synced: 1, failed: 0 });
});

describe("Google calendar connection actions", () => {
  it("moves active appointments when the selected calendar changes and cleans the old calendar", async () => {
    const result = await updateCalendarConnectionAction("conn-1", "new-cal");
    expect(result.ok).toBe(true);
    expect(mocks.store.calendarConnections[0].calendarId).toBe("new-cal");
    expect(mocks.store.appointments[0].googleEventId).toBeUndefined();
    expect(mocks.store.appointments[0].syncStatus).toBe("pending");
    // Completed history keeps its original event reference.
    expect(mocks.store.appointments[1].googleEventId).toBe("evt-done");
    expect(mocks.deleteEvents).toHaveBeenCalledWith("agent-1", "old-cal", ["evt-active"]);
    expect(mocks.syncUser).toHaveBeenCalledWith("agent-1");
  });

  it("does not delete or re-sync events when saving the same calendar", async () => {
    const result = await updateCalendarConnectionAction("conn-1", "old-cal");
    expect(result.ok).toBe(true);
    expect(mocks.deleteEvents).not.toHaveBeenCalled();
    expect(mocks.syncUser).not.toHaveBeenCalled();
    expect(mocks.store.appointments[0].googleEventId).toBe("evt-active");
  });

  it("prevents a user from editing another agent's calendar connection", async () => {
    const result = await updateCalendarConnectionAction("conn-2", "hijacked");
    expect(result.ok).toBe(false);
    expect(mocks.store.calendarConnections[1].calendarId).toBe("primary");
  });

  it("keeps YouTube connected after one account disconnects if another Google account remains", async () => {
    const result = await disconnectGoogleAction("agent-1");
    expect(result.ok).toBe(true);
    expect(mocks.store.secrets.google["agent-1"]).toBeUndefined();
    expect(mocks.store.calendarConnections[0]).toMatchObject({ status: "disconnected" });
    expect(mocks.store.calendarConnections[0].youtubeChannelId).toBeUndefined();
    expect(mocks.store.channels[0].status).toBe("connected");

    mocks.user = { id: "agent-2", role: "agent" };
    await disconnectGoogleAction("agent-2");
    expect(mocks.store.channels[0].status).toBe("disconnected");
  });
});
