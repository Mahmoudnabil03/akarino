import { describe, expect, it } from "vitest";
import { buildOfficeMorningReminders, officeAgentConflict, officeDateTimeToIso } from "@/lib/office-reminders";
import type { OfficeVisit } from "@/server/db/types";

const visit = (id: string, agentId: string, start: string, status: OfficeVisit["status"] = "confirmed"): OfficeVisit => ({
  id, agentId, start, status, contactId: "c", location: "Office", organizationId: "org", createdAt: start, updatedAt: start,
});
describe("office morning reminders", () => {
  it("uses office time, groups by agent and excludes cancelled or other-day visits", () => {
    const visits = [
      visit("a", "one", "2026-01-11T09:00:00Z"),
      visit("b", "two", "2026-01-11T11:00:00Z"),
      visit("c", "one", "2026-01-11T12:00:00Z", "cancelled"),
      visit("d", "one", "2026-01-12T09:00:00Z"),
    ];
    expect(buildOfficeMorningReminders(visits, new Date("2026-01-11T06:59:00Z"), "Africa/Cairo", "09:00")).toEqual([]);
    const reminders = buildOfficeMorningReminders(visits, new Date("2026-01-11T07:05:00Z"), "Africa/Cairo", "09:00");
    expect(reminders.map(item => [item.agentId, item.visitIds])).toEqual([["one", ["a"]], ["two", ["b"]]]);
  });
  it("converts office wall time to UTC", () => {
    expect(officeDateTimeToIso("2026-01-11T10:30", "Africa/Cairo")).toBe("2026-01-11T08:30:00.000Z");
  });
  it("detects overlapping visits for the same agent and allows adjacent visits", () => {
    const visits = [visit("a", "one", "2026-01-11T09:00:00Z")];
    expect(officeAgentConflict("one", "2026-01-11T09:15:00Z", "2026-01-11T09:45:00Z", visits, [])).toBe(true);
    expect(officeAgentConflict("one", "2026-01-11T09:30:00Z", "2026-01-11T10:00:00Z", visits, [])).toBe(false);
    expect(officeAgentConflict("two", "2026-01-11T09:15:00Z", "2026-01-11T09:45:00Z", visits, [])).toBe(false);
    expect(officeAgentConflict("one", "2026-01-11T09:00:00Z", "2026-01-11T09:30:00Z", visits, [], "a")).toBe(false);
  });
});
