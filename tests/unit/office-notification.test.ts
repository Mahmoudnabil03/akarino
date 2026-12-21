import { describe, expect, it, vi } from "vitest";
import type { StoreData } from "@/server/db/types";

const memory = vi.hoisted(() => ({ store: null as unknown as StoreData, writes: 0 }));
vi.mock("@/server/db/repository", () => ({
  readStore: async () => memory.store,
  transact: async (fn: (store: StoreData) => unknown) => { memory.writes++; return fn(memory.store); },
}));
import { sendOfficeMorningReminders } from "@/server/calendar/office-reminders";

describe("office notifications", () => {
  it("creates one private reminder per agent and day and avoids repeat writes", async () => {
    memory.store = {
      organization: { id: "org", timezone: "Africa/Cairo", businessHours: { start: "09:00" } },
      users: [{ id: "agent", active: true }], contacts: [{ id: "customer", name: "Customer" }], notifications: [],
      officeVisits: [{ id: "visit", agentId: "agent", contactId: "customer", start: "2026-01-11T10:00:00Z", status: "confirmed" }],
    } as unknown as StoreData;
    const now = new Date("2026-01-11T07:05:00Z");
    expect(await sendOfficeMorningReminders(now)).toBe(1);
    expect(memory.store.notifications[0]).toMatchObject({ userId: "agent", kind: "appointment", read: false });
    expect(await sendOfficeMorningReminders(now)).toBe(0);
    expect(memory.writes).toBe(1);
    expect(memory.store.notifications).toHaveLength(1);
    memory.store.officeVisits![0].status = "cancelled";
    expect(await sendOfficeMorningReminders(now)).toBe(0);
    expect(memory.store.notifications).toHaveLength(0);
  });
});
