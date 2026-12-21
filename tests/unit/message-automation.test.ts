import { beforeEach, describe, expect, it, vi } from "vitest";
import { processMessageAutomation } from "@/server/conversations/automation";

const mocks = vi.hoisted(() => ({
  store: {
    drafts: [{ id: "draft", sourceMessageId: "msg", conversationId: "conv", conversationVersion: 1 }],
    messages: [{ id: "msg", conversationId: "conv", direction: "incoming", text: "تمام بكرة الساعة ٣ العصر في المكتب", createdAt: "2099-07-12T10:00:00Z" }],
    leads: [{ id: "lead", conversationId: "conv", contactId: "contact", assigneeId: "agent", qualification: "qualifying", updatedAt: "2099-07-12T09:00:00Z" }],
    conversations: [{ id: "conv", version: 1 }], knowledge: [], auditLogs: [], officeVisits: [], appointments: [], notifications: [], calendarConnections: [],
    listings: [{ id: "listing", title: "Palm Residence", externalId: "UNIT-1234", status: "available" }], organization: { id: "org" },
  },
  analyze: vi.fn(), audit: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/server/ai/message-analysis", () => ({ analyzeMessage: mocks.analyze }));
vi.mock("@/server/db/repository", () => ({
  readStore: async () => mocks.store, transact: async (fn: (store: typeof mocks.store) => unknown) => fn(mocks.store),
  audit: mocks.audit, id: (prefix: string) => `${prefix}-id`, now: () => "2099-07-12T10:00:00Z",
}));

beforeEach(() => {
  mocks.store.drafts = [{ id: "draft", sourceMessageId: "msg", conversationId: "conv", conversationVersion: 1 }];
  mocks.store.leads[0].qualification = "qualifying";
  mocks.store.messages[0].text = "تمام بكرة الساعة ٣ العصر في المكتب";
  mocks.store.officeVisits = []; mocks.store.appointments = []; mocks.store.notifications = []; mocks.store.auditLogs = [];
  mocks.analyze.mockReset().mockResolvedValue({ suggested_stage: "qualified", confidence: 0.94, evidence: "تمام", knowledge_ids: [],
    appointment: { requested: true, confirmed: true, kind: "office", start_iso: null, confirmation_quote: "تمام", time_quote: "بكرة الساعة ٣ العصر" } });
  mocks.audit.mockClear();
});

describe("saved message automation", () => {
  it("applies a permitted stage and books one confirmed office visit across regenerated drafts", async () => {
    await processMessageAutomation("draft");
    expect(mocks.store.leads[0].qualification).toBe("qualified");
    expect(mocks.store.officeVisits).toHaveLength(1);
    mocks.store.drafts.push({ id: "second", sourceMessageId: "msg", conversationId: "conv", conversationVersion: 1 });
    await processMessageAutomation("second");
    expect(mocks.store.officeVisits).toHaveLength(1);
    expect(mocks.analyze).toHaveBeenCalledTimes(1);
  });
  it("leaves the lead and calendar unchanged when analysis is unavailable", async () => {
    mocks.analyze.mockResolvedValue(null);
    await processMessageAutomation("draft");
    expect(mocks.store.leads[0].qualification).toBe("qualifying");
    expect(mocks.store.officeVisits).toHaveLength(0);
  });
  it("books a viewing when the confirmed message names one available listing", async () => {
    mocks.store.messages[0].text = "تمام بكرة الساعة ٣ العصر Palm Residence";
    mocks.analyze.mockResolvedValue({ suggested_stage: null, confidence: 0.94, evidence: "تمام", knowledge_ids: [],
      appointment: { requested: true, confirmed: true, kind: "viewing", start_iso: null, confirmation_quote: "تمام", time_quote: "بكرة الساعة ٣ العصر" } });
    await processMessageAutomation("draft");
    expect(mocks.store.appointments).toHaveLength(1);
  });
});
