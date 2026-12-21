import { describe, expect, it } from "vitest";
import { groupLeadStages } from "@/lib/lead-stage-summary";
import type { AppState, Lead } from "@/server/db/types";

const lead = (id: string, qualification: Lead["qualification"], updatedAt: string): Lead => ({
  id, qualification, updatedAt, contactId: id, conversationId: id, organizationId: "org",
  currency: "EGP", preferredAreas: [], source: "simulator",
});
describe("lead stage summaries", () => {
  it("groups existing stages and chooses the next confirmed appointment", () => {
    const state = {
      conversations: [], officeVisits: [],
      appointments: [
        { contactId: "a", start: "2026-01-12T10:00:00Z", status: "confirmed" },
        { contactId: "a", start: "2026-01-11T10:00:00Z", status: "cancelled" },
        { contactId: "a", start: "2026-01-13T10:00:00Z", status: "confirmed" },
      ],
    } as unknown as AppState;
    const groups = groupLeadStages([lead("a", "new", "2026-01-10T10:00:00Z"), lead("b", "qualified", "2026-01-10T10:00:00Z")], state, "2026-01-11T09:00:00Z");
    expect(groups.map(group => group.stage)).toEqual(["new", "qualifying", "qualified", "viewing", "won", "lost"]);
    expect(groups[0].leads[0].nextAppointment).toBe("2026-01-12T10:00:00Z");
    expect(groups[2].leads[0].nextAppointment).toBeUndefined();
  });
});
