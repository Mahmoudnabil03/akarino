import { beforeEach, describe, expect, it, vi } from "vitest";
import { processMessageAutomation, retryMessageAutomation } from "@/server/conversations/automation";
import {
  acceptStageSuggestionAction, rejectStageSuggestionAction, retryMessageAnalysisAction,
  undoAutomaticBookingAction, undoAutomaticStageAction,
} from "@/server/actions/conversations";

type AnyRecord = Record<string, unknown>;
interface TestStore {
  drafts: AnyRecord[]; messages: AnyRecord[]; leads: AnyRecord[]; conversations: AnyRecord[];
  knowledge: AnyRecord[]; auditLogs: AnyRecord[]; officeVisits: AnyRecord[]; appointments: AnyRecord[];
  notifications: AnyRecord[]; calendarConnections: AnyRecord[]; listings: AnyRecord[];
  organization: { id: string };
}

const mocks = vi.hoisted(() => {
  const state = {
    clock: "2099-07-12T10:00:00Z",
    runtimeAvailable: false,
    store: {
      drafts: [], messages: [], leads: [], conversations: [], knowledge: [], auditLogs: [],
      officeVisits: [], appointments: [], notifications: [], calendarConnections: [],
      listings: [{ id: "listing", title: "Palm Residence", externalId: "UNIT-1234", status: "available" }],
      organization: { id: "org" },
    } as TestStore,
    analyze: vi.fn(),
    sync: vi.fn(),
    audit: vi.fn(),
  };
  state.audit.mockImplementation((store: TestStore, entry: AnyRecord) => {
    store.auditLogs.unshift({ id: `audit-${store.auditLogs.length + 1}`, organizationId: "org", createdAt: state.clock, ...entry });
  });
  return state;
});

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/server/auth/session", () => ({ requireUser: async () => ({ id: "user-1", role: "admin", name: "Admin" }) }));
vi.mock("@/server/auth/access", () => ({
  ASSIGN_DENIED_MESSAGE: "denied", assertConversationAccess: () => undefined, canAssignRecords: () => true,
  appendAssignmentHistory: () => undefined, canMutateLead: () => true,
}));
vi.mock("@/server/channels", () => ({ getChannelAdapter: vi.fn() }));
vi.mock("@/server/conversations/drafts", () => ({ createDraft: vi.fn() }));
vi.mock("@/server/ai/message-analysis", () => ({
  analyzeMessage: mocks.analyze,
  normalizeAnalysis: (analysis: AnyRecord, message: string) => ({
    ...analysis,
    evidence: analysis.evidence && message.includes(String(analysis.evidence)) ? analysis.evidence : "",
  }),
}));
vi.mock("@/server/ai/workers-model", () => ({
  modelRuntimeAvailable: () => mocks.runtimeAvailable,
  runStructuredModel: vi.fn(),
}));
vi.mock("@/server/calendar/google", () => ({ synchronizeGoogleAppointment: mocks.sync }));
vi.mock("@/server/db/repository", () => ({
  readStore: async () => mocks.store,
  transact: async (fn: (store: TestStore) => unknown) => fn(mocks.store),
  audit: mocks.audit,
  id: (prefix: string) => `${prefix}-id`,
  now: () => mocks.clock,
  requireRecord: (record: unknown, label = "السجل") => {
    if (!record) throw new Error(`${label} غير موجود`);
    return record;
  },
}));

const MESSAGE_AT = "2099-07-12T10:00:00Z";
const TOMORROW_OFFICE = "2099-07-13T12:00:00.000Z";

function analysis(overrides: AnyRecord = {}) {
  return {
    suggested_stage: "qualified", confidence: 0.94, evidence: "تمام",
    appointment: { requested: true, confirmed: true, kind: "office", start_iso: null, confirmation_quote: "تمام", time_quote: "بكرة الساعة ٣ العصر" },
    ...overrides,
  };
}

beforeEach(() => {
  mocks.clock = MESSAGE_AT;
  mocks.runtimeAvailable = false;
  mocks.store.drafts = [{ id: "draft", sourceMessageId: "msg", conversationId: "conv", conversationVersion: 1, knowledgeIds: [], analysis: analysis() }];
  mocks.store.messages = [{
    id: "msg", conversationId: "conv", direction: "incoming", text: "تمام بكرة الساعة ٣ العصر في المكتب",
    createdAt: MESSAGE_AT, processing: { status: "pending", updatedAt: MESSAGE_AT },
  }];
  mocks.store.leads = [{ id: "lead", conversationId: "conv", contactId: "contact", assigneeId: "agent", qualification: "qualifying", updatedAt: "2099-07-12T09:00:00Z" }];
  mocks.store.conversations = [{ id: "conv", version: 1 }];
  mocks.store.auditLogs = []; mocks.store.officeVisits = []; mocks.store.appointments = [];
  mocks.store.notifications = []; mocks.store.calendarConnections = [];
  mocks.analyze.mockReset();
  mocks.sync.mockReset().mockResolvedValue({ synced: true, message: "ok" });
  mocks.audit.mockClear();
});

describe("saved message automation", () => {
  it("applies the saved analysis once and books one office visit across regenerated drafts", async () => {
    const result = await processMessageAutomation("draft");
    expect(result.outcome).toBe("completed");
    expect(mocks.store.leads[0].qualification).toBe("qualified");
    expect(mocks.store.officeVisits).toHaveLength(1);
    expect(mocks.store.messages[0].processing).toMatchObject({ status: "completed" });
    expect(mocks.store.drafts[0].automation).toMatchObject({ stageDecision: "applied", previousStage: "qualifying" });
    expect(mocks.analyze).not.toHaveBeenCalled();

    mocks.store.drafts.push({ id: "second", sourceMessageId: "msg", conversationId: "conv", conversationVersion: 1 });
    const duplicate = await processMessageAutomation("second");
    expect(duplicate.outcome).toBe("completed");
    expect(mocks.store.officeVisits).toHaveLength(1);
    expect(mocks.store.drafts[1].automation).toMatchObject({ stageDecision: "applied" });
    expect(mocks.analyze).not.toHaveBeenCalled();

    // Re-running the same draft (duplicate webhook/delivery) changes nothing.
    await processMessageAutomation("draft");
    expect(mocks.store.officeVisits).toHaveLength(1);
  });

  it("skips when no analysis or model runtime is available and reports failure when the runtime exists", async () => {
    mocks.store.drafts[0].analysis = undefined;
    const skipped = await processMessageAutomation("draft");
    expect(skipped).toMatchObject({ outcome: "skipped", reason: "model_unavailable" });
    expect(mocks.store.messages[0].processing).toMatchObject({ status: "skipped", reason: "model_unavailable" });
    expect(mocks.store.leads[0].qualification).toBe("qualifying");
    expect(mocks.store.officeVisits).toHaveLength(0);
    expect(mocks.analyze).not.toHaveBeenCalled();

    mocks.runtimeAvailable = true;
    const failed = await processMessageAutomation("draft");
    expect(failed).toMatchObject({ outcome: "failed", reason: "analysis_failed" });
    expect(mocks.store.messages[0].processing).toMatchObject({ status: "failed", reason: "analysis_failed" });
  });

  it("retries through the standalone analyzer, stores the analysis and then applies it once", async () => {
    mocks.store.drafts[0].analysis = undefined;
    mocks.runtimeAvailable = true;
    mocks.analyze.mockResolvedValue({
      ...analysis(), intent: "APPOINTMENT", reply_suggestion: "", knowledge_ids: [],
      appointment: { requested: true, confirmed: true, kind: "office", start_iso: null, confirmation_quote: "تمام", time_quote: "بكرة الساعة ٣ العصر" },
    });
    const result = await retryMessageAutomation("draft");
    expect(result.outcome).toBe("completed");
    expect(mocks.analyze).toHaveBeenCalledTimes(1);
    expect(mocks.store.drafts[0].analysis).toMatchObject({ suggested_stage: "qualified", confidence: 0.94 });
    expect(mocks.store.leads[0].qualification).toBe("qualified");
    expect(mocks.store.officeVisits).toHaveLength(1);
  });

  it("reports retry failures without calling the model again when the runtime is missing", async () => {
    mocks.store.drafts[0].analysis = undefined;
    mocks.analyze.mockResolvedValue(null);
    const result = await retryMessageAutomation("draft");
    expect(result).toMatchObject({ outcome: "skipped", reason: "model_unavailable" });
    expect(mocks.store.leads[0].qualification).toBe("qualifying");
  });

  it("books a viewing, marks calendar sync pending and dispatches Google sync once", async () => {
    mocks.store.messages[0].text = "تمام بكرة الساعة ٣ العصر Palm Residence";
    mocks.store.drafts[0].analysis = analysis({
      suggested_stage: null,
      appointment: { requested: true, confirmed: true, kind: "viewing", start_iso: null, confirmation_quote: "تمام", time_quote: "بكرة الساعة ٣ العصر" },
    });
    mocks.store.calendarConnections = [{ userId: "agent", status: "connected" }];
    const result = await processMessageAutomation("draft");
    expect(mocks.store.appointments).toHaveLength(1);
    expect(mocks.store.appointments[0]).toMatchObject({ id: "apt-id", listingId: "listing", syncStatus: "pending", status: "confirmed" });
    expect(result.syncAppointmentId).toBe("apt-id");
    expect(mocks.sync).toHaveBeenCalledTimes(1);
    expect(mocks.sync).toHaveBeenCalledWith("apt-id");
    expect(mocks.store.drafts[0].automation).toMatchObject({ appointment: { status: "booked", kind: "viewing", appointmentId: "apt-id" } });
  });

  it("marks a not-connected calendar without failing the booking", async () => {
    mocks.store.messages[0].text = "تمام بكرة الساعة ٣ العصر Palm Residence";
    mocks.store.drafts[0].analysis = analysis({
      suggested_stage: null,
      appointment: { requested: true, confirmed: true, kind: "viewing", start_iso: null, confirmation_quote: "تمام", time_quote: "بكرة الساعة ٣ العصر" },
    });
    await processMessageAutomation("draft");
    expect(mocks.store.appointments[0]).toMatchObject({ syncStatus: "not_connected" });
  });

  it("keeps stale messages and messages with a newer incoming reply from changing anything", async () => {
    mocks.store.conversations[0].version = 2;
    const versionMismatch = await processMessageAutomation("draft");
    expect(versionMismatch).toMatchObject({ outcome: "skipped", reason: "stale_message" });
    expect(mocks.store.leads[0].qualification).toBe("qualifying");
    expect(mocks.store.officeVisits).toHaveLength(0);

    mocks.store.conversations[0].version = 1;
    mocks.store.messages.push({ id: "msg-newer", conversationId: "conv", direction: "incoming", text: "أحدث", createdAt: "2099-07-12T10:05:00Z" });
    const superseded = await processMessageAutomation("draft");
    expect(superseded).toMatchObject({ outcome: "skipped", reason: "stale_message" });
    expect(mocks.store.officeVisits).toHaveLength(0);
  });

  it("reports an appointment conflict instead of double-booking the agent", async () => {
    mocks.store.officeVisits = [{ id: "existing", contactId: "other", agentId: "agent", start: TOMORROW_OFFICE, durationMinutes: 30, status: "confirmed" }];
    await processMessageAutomation("draft");
    expect(mocks.store.officeVisits).toHaveLength(1);
    expect(mocks.store.drafts[0].automation).toMatchObject({ appointment: { status: "conflict" } });
    expect(mocks.store.messages[0].processing).toMatchObject({ status: "completed" });
  });

  it("keeps an unassigned lead's appointment as unassigned and notifies the admin queue", async () => {
    mocks.store.leads[0].assigneeId = undefined;
    await processMessageAutomation("draft");
    expect(mocks.store.officeVisits).toHaveLength(0);
    expect(mocks.store.drafts[0].automation).toMatchObject({ appointment: { status: "unassigned" } });
    expect(mocks.store.notifications.some((item) => item.kind === "appointment")).toBe(true);
  });

  it("keeps tentative requests and DST-invalid times as drafts", async () => {
    mocks.store.drafts[0].analysis = analysis({
      suggested_stage: null,
      appointment: { requested: true, confirmed: false, kind: "office", start_iso: null, confirmation_quote: "", time_quote: "بكرة الساعة ٣ العصر" },
    });
    await processMessageAutomation("draft");
    expect(mocks.store.officeVisits).toHaveLength(0);
    expect(mocks.store.drafts[0].automation).toMatchObject({ appointment: { status: "draft" } });

    // Cairo springs forward at midnight on 2026-04-24; 00:30 does not exist.
    mocks.store.drafts = [{ id: "dst", sourceMessageId: "dst-msg", conversationId: "conv", conversationVersion: 1, knowledgeIds: [], analysis: analysis({
      suggested_stage: null,
      appointment: { requested: true, confirmed: true, kind: "office", start_iso: null, confirmation_quote: "تمام", time_quote: "12:30 الصبح" },
    }) }];
    mocks.store.messages = [{ id: "dst-msg", conversationId: "conv", direction: "incoming", text: "تمام بكرة 12:30 الصبح في المكتب", createdAt: "2026-04-23T21:00:00Z" }];
    mocks.store.leads[0].updatedAt = "2026-04-23T20:00:00Z";
    await processMessageAutomation("dst");
    expect(mocks.store.officeVisits).toHaveLength(0);
    expect(mocks.store.drafts[0].automation).toMatchObject({ appointment: { status: "draft" } });
  });
});

describe("automation review actions", () => {
  async function seedAppliedStage() {
    mocks.store.drafts = [{
      id: "draft", sourceMessageId: "msg", conversationId: "conv", conversationVersion: 1, knowledgeIds: [],
      automation: { stage: "qualified", stageDecision: "applied", previousStage: "qualifying", stageChangedAt: MESSAGE_AT,
        evidence: "تمام", confidence: 0.94, knowledgeIds: [], appointment: { status: "none" } },
    }];
    mocks.store.leads[0].qualification = "qualified";
  }

  it("supports explicit accept and reject for stage suggestions", async () => {
    mocks.store.drafts = [{
      id: "draft", sourceMessageId: "msg", conversationId: "conv", conversationVersion: 1, knowledgeIds: [],
      automation: { stage: "qualified", stageDecision: "suggest", previousStage: "qualifying",
        evidence: "تمام", confidence: 0.7, knowledgeIds: [], appointment: { status: "none" } },
    }];
    expect((await acceptStageSuggestionAction("draft")).ok).toBe(true);
    expect(mocks.store.leads[0].qualification).toBe("qualified");
    expect(mocks.store.drafts[0].automation).toMatchObject({ stageDecision: "applied" });
    // A second accept is rejected.
    expect((await acceptStageSuggestionAction("draft")).ok).toBe(false);
    expect((await undoAutomaticStageAction("draft")).ok).toBe(true);
    expect(mocks.store.leads[0].qualification).toBe("qualifying");
    expect(mocks.store.drafts[0].automation).toMatchObject({ stageDecision: "undone" });

    mocks.store.drafts = [{
      id: "reject", sourceMessageId: "msg", conversationId: "conv", conversationVersion: 1, knowledgeIds: [],
      automation: { stage: "won", stageDecision: "suggest", previousStage: "qualifying",
        evidence: "دفعت", confidence: 0.7, knowledgeIds: [], appointment: { status: "none" } },
    }];
    expect((await rejectStageSuggestionAction("reject")).ok).toBe(true);
    expect(mocks.store.drafts[0].automation).toMatchObject({ stageDecision: "rejected" });
    expect(mocks.store.leads[0].qualification).toBe("qualifying");
  });

  it("refuses undo after a later human edit or stage change", async () => {
    await seedAppliedStage();
    mocks.store.leads[0].qualification = "viewing";
    const changed = await undoAutomaticStageAction("draft");
    expect(changed.ok).toBe(false);
    expect(mocks.store.leads[0].qualification).toBe("viewing");

    await seedAppliedStage();
    mocks.clock = "2099-07-12T10:30:00Z";
    mocks.store.auditLogs.push({ id: "manual", entityType: "lead", entityId: "lead", action: "lead.updated", createdAt: mocks.clock });
    const edited = await undoAutomaticStageAction("draft");
    expect(edited.ok).toBe(false);
    expect(mocks.store.leads[0].qualification).toBe("qualified");
  });

  it("undoes an automatic office booking unless a human changed it", async () => {
    mocks.store.officeVisits = [{ id: "visit-id", contactId: "contact", agentId: "agent", start: TOMORROW_OFFICE, durationMinutes: 30, status: "confirmed", createdAt: MESSAGE_AT, updatedAt: MESSAGE_AT }];
    mocks.store.drafts = [{
      id: "draft", sourceMessageId: "msg", conversationId: "conv", conversationVersion: 1, knowledgeIds: [],
      automation: { stageDecision: "applied", previousStage: "qualifying", evidence: "تمام", confidence: 0.9, knowledgeIds: [],
        appointment: { status: "booked", kind: "office", start: TOMORROW_OFFICE, visitId: "visit-id" } },
    }];
    expect((await undoAutomaticBookingAction("draft")).ok).toBe(true);
    expect(mocks.store.officeVisits[0].status).toBe("cancelled");
    expect(mocks.store.drafts[0].automation).toMatchObject({ appointment: { status: "undone" } });

    mocks.store.officeVisits = [{ id: "visit-id", contactId: "contact", agentId: "agent", start: TOMORROW_OFFICE, durationMinutes: 45, status: "confirmed", createdAt: MESSAGE_AT, updatedAt: "2099-07-12T11:00:00Z" }];
    (mocks.store.drafts[0].automation as AnyRecord).appointment = { status: "booked", kind: "office", start: TOMORROW_OFFICE, visitId: "visit-id" };
    expect((await undoAutomaticBookingAction("draft")).ok).toBe(false);
    expect(mocks.store.officeVisits[0].status).toBe("confirmed");
  });

  it("undoes an automatic viewing and removes the synced Google event", async () => {
    mocks.store.appointments = [{ id: "apt-id", contactId: "contact", listingId: "listing", agentId: "agent", start: TOMORROW_OFFICE, end: "2099-07-13T12:30:00.000Z", status: "confirmed", syncStatus: "synced", googleEventId: "event-1", createdAt: MESSAGE_AT, updatedAt: MESSAGE_AT }];
    mocks.store.drafts = [{
      id: "draft", sourceMessageId: "msg", conversationId: "conv", conversationVersion: 1, knowledgeIds: [],
      automation: { stageDecision: "applied", previousStage: "qualifying", evidence: "تمام", confidence: 0.9, knowledgeIds: [],
        appointment: { status: "booked", kind: "viewing", start: TOMORROW_OFFICE, appointmentId: "apt-id" } },
    }];
    expect((await undoAutomaticBookingAction("draft")).ok).toBe(true);
    expect(mocks.store.appointments[0]).toMatchObject({ status: "cancelled", syncStatus: "pending" });
    expect(mocks.sync).toHaveBeenCalledWith("apt-id");

    mocks.store.appointments = [{ id: "apt-id", contactId: "contact", listingId: "listing", agentId: "agent", start: TOMORROW_OFFICE, end: "2099-07-13T12:30:00.000Z", status: "confirmed", syncStatus: "synced", createdAt: MESSAGE_AT, updatedAt: MESSAGE_AT }];
    mocks.store.auditLogs.push({ id: "resched", entityType: "appointment", entityId: "apt-id", action: "appointment.rescheduled", createdAt: "2099-07-12T11:00:00Z" });
    (mocks.store.drafts[0].automation as AnyRecord).appointment = { status: "booked", kind: "viewing", start: TOMORROW_OFFICE, appointmentId: "apt-id" };
    expect((await undoAutomaticBookingAction("draft")).ok).toBe(false);
    expect(mocks.store.appointments[0].status).toBe("confirmed");
  });

  it("retries a failed message analysis through the server action", async () => {
    mocks.store.drafts[0].analysis = undefined;
    mocks.store.drafts[0].automation = undefined;
    mocks.store.messages[0].processing = { status: "failed", reason: "analysis_failed", updatedAt: MESSAGE_AT };
    mocks.runtimeAvailable = true;
    mocks.analyze.mockResolvedValue({ ...analysis(), intent: "APPOINTMENT", reply_suggestion: "", knowledge_ids: [] });
    const result = await retryMessageAnalysisAction("draft");
    expect(result.ok).toBe(true);
    expect(mocks.store.leads[0].qualification).toBe("qualified");
    expect(mocks.store.officeVisits).toHaveLength(1);
  });
});
