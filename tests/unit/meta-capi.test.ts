import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { StoreData } from "@/server/db/types";
import { buildCapiLeadEvent, normalizeCapiEmail, normalizeCapiName, normalizeCapiPhone, postCapiEvent, sha256Hex, splitCapiName } from "@/server/meta/capi-payload";
import { capiLeadStageKey, recordLeadStageEvents, snapshotLeadStages } from "@/server/meta/capi-outbox";
import { flushPendingCapiEvents } from "@/server/meta/capi";

const mocks = vi.hoisted(() => ({
  env: {
    metaCapiDatasetId: "",
    metaCapiAccessToken: "",
    metaCapiApiVersion: "v27.0",
    metaCapiLeadEventSource: "Akarino",
    metaCapiTestEventCode: "",
  },
  store: undefined as unknown as StoreData,
}));

vi.mock("@/lib/env", () => ({ env: mocks.env }));

vi.mock("@/server/db/repository", () => ({
  readStore: async () => structuredClone(mocks.store),
  transact: async (mutation: (store: StoreData) => unknown) => mutation(mocks.store),
}));

function makeStore(): StoreData {
  const lead = {
    id: "lead-1", organizationId: "org-akarino", contactId: "contact-1", conversationId: "conv-1",
    currency: "EGP" as const, preferredAreas: [], qualification: "new" as const, source: "messenger" as const,
    updatedAt: "2026-12-22T10:00:00.000Z",
  };
  return {
    revision: 1,
    organization: {
      id: "org-akarino", name: "Akarino", nameEn: "Akarino", slug: "akarino", timezone: "Africa/Cairo",
      businessHours: { start: "10:00", end: "20:00", workdays: [0, 1, 2, 3, 4, 6] },
      phone: "", email: "", retentionDays: 730,
      notifications: { failedSends: true, newDrafts: true, appointments: true, dailyDigest: false },
      playbook: "",
    },
    users: [], channels: [], listings: [],
    contacts: [{
      id: "contact-1", organizationId: "org-akarino", name: "Test Lead", username: "lead-1",
      phone: "+20 100 555 0182", email: "Lead@Example.com", consentToContact: true, avatarColor: "#000", createdAt: "2026-12-22T09:00:00.000Z",
    }],
    conversations: [], messages: [], leads: [lead], drafts: [], feedback: [], appointments: [],
    calendarConnections: [], knowledge: [], agentVersions: [], evaluations: [], imports: [], auditLogs: [], notifications: [],
    automation: { globalEnabled: false, rules: [] },
    secrets: { meta: {}, google: {}, webhookEvents: [], capiEvents: [] },
  } as StoreData;
}

function configureCapi() {
  mocks.env.metaCapiDatasetId = "1134165906136665";
  mocks.env.metaCapiAccessToken = "test-token";
  mocks.env.metaCapiApiVersion = "v27.0";
  mocks.env.metaCapiLeadEventSource = "Akarino";
  mocks.env.metaCapiTestEventCode = "";
}

describe("Meta CAPI payload", () => {
  it("normalizes and hashes email and phone like Meta expects", () => {
    expect(normalizeCapiEmail("  Test@Example.COM ")).toBe("test@example.com");
    expect(sha256Hex(normalizeCapiEmail("Test@Example.com"))).toBe("973dfe463ec85785f5f95af5ba3906eedb2d931c24e69824a89ea65dba4e813b");
    expect(normalizeCapiPhone("+20 100 555 0182")).toBe("201005550182");
    expect(normalizeCapiPhone("0100 555 0182")).toBe("201005550182");
    expect(normalizeCapiPhone("0020-100-555-0182")).toBe("201005550182");
    expect(sha256Hex(normalizeCapiPhone("+20 100 555 0182"))).toBe("4d5b10fd44c4ceae29cd66255da92ae47186090d3c7467d2927ef89e7a7bc0bc");
  });

  it("builds a Conversion Leads CRM payload with required parameters", () => {
    const event = buildCapiLeadEvent({
      leadId: "lead-1", stage: "qualified", eventTime: 1766400000, leadEventSource: "Akarino",
      email: "Test@Example.com", phone: "+20 100 555 0182", metaLeadId: "1234567890123456",
    });
    expect(event).toEqual({
      event_name: "Lead",
      event_time: 1766400000,
      action_source: "system_generated",
      event_id: "akarino:lead:lead-1:qualified",
      user_data: {
        lead_id: "1234567890123456",
        em: ["973dfe463ec85785f5f95af5ba3906eedb2d931c24e69824a89ea65dba4e813b"],
        ph: ["4d5b10fd44c4ceae29cd66255da92ae47186090d3c7467d2927ef89e7a7bc0bc"],
      },
      custom_data: { event_source: "crm", lead_event_source: "Akarino" },
    });
    expect(JSON.stringify(event)).not.toContain("Lead@Example.com");
    expect(JSON.stringify(event)).not.toContain("01005550182");
  });

  it("omits invalid Meta lead ids and returns null without usable customer information", () => {
    const withBadLeadId = buildCapiLeadEvent({
      leadId: "lead-1", stage: "new", eventTime: 1766400000, email: "lead@example.com", metaLeadId: "123",
    });
    expect(withBadLeadId?.user_data.lead_id).toBeUndefined();
    expect(withBadLeadId?.user_data.em).toHaveLength(1);
    const withLeadIdOnly = buildCapiLeadEvent({
      leadId: "lead-1", stage: "new", eventTime: 1766400000, metaLeadId: "1234567890123456",
    });
    expect(withLeadIdOnly?.user_data).toEqual({ lead_id: "1234567890123456" });
    expect(buildCapiLeadEvent({ leadId: "lead-1", stage: "new", eventTime: 1766400000, email: "not-an-email", phone: "12" })).toBeNull();
  });

  it("includes hashed first/last name and a valid click id, and ignores an invalid one", () => {
    const names = splitCapiName("  Maha   Nabil ");
    expect(names).toEqual({ firstName: "Maha", lastName: "Nabil" });
    expect(splitCapiName("Solo")).toEqual({ firstName: "Solo" });
    expect(splitCapiName("   ")).toEqual({});
    expect(normalizeCapiName("  Maha ")).toBe("maha");
    const event = buildCapiLeadEvent({
      leadId: "lead-1", stage: "new", eventTime: 1766400000, email: "lead@example.com",
      fbc: "fb.1.1766400000000.AbCdEf123", firstName: "  MAHA ", lastName: "Nabil",
    });
    expect(event?.user_data).toMatchObject({
      fbc: "fb.1.1766400000000.AbCdEf123",
      fn: [sha256Hex("maha")],
      ln: [sha256Hex("nabil")],
    });
    expect(JSON.stringify(event)).not.toContain("Maha");
    const badFbc = buildCapiLeadEvent({
      leadId: "lead-1", stage: "new", eventTime: 1766400000, email: "lead@example.com", fbc: "not-a-click-id",
    });
    expect(badFbc?.user_data.fbc).toBeUndefined();
  });

  it("posts to v27.0 dataset endpoint with access token and optional test_event_code", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ events_received: 1, fbtrace_id: "trace-1" }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const event = buildCapiLeadEvent({ leadId: "lead-1", stage: "new", eventTime: 1766400000, email: "lead@example.com" })!;
    const result = await postCapiEvent({ datasetId: "1134165906136665", accessToken: "secret", apiVersion: "v27.0", testEventCode: "TEST123" }, event);
    expect(result).toMatchObject({ ok: true, eventsReceived: 1, fbtraceId: "trace-1" });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://graph.facebook.com/v27.0/1134165906136665/events?access_token=secret");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({ data: [event], test_event_code: "TEST123" });
  });

  it("returns Graph API errors without retrying 4xx responses", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      error: { message: "Invalid OAuth access token", code: 190, error_subcode: 463, fbtrace_id: "trace-err" },
    }), { status: 400 })));
    const event = buildCapiLeadEvent({ leadId: "lead-1", stage: "new", eventTime: 1766400000, email: "lead@example.com" })!;
    const result = await postCapiEvent({ datasetId: "1134165906136665", accessToken: "bad" }, event);
    expect(result).toMatchObject({ ok: false, retryable: false, status: 400, fbtraceId: "trace-err" });
    expect(result.error).toContain("Invalid OAuth access token");
    expect(result.error).toContain("code 190/463");
  });
});

describe("Meta CAPI outbox", () => {
  beforeEach(() => {
    mocks.store = makeStore();
    configureCapi();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("enqueues a pending event for a new lead with the initial raw stage", () => {
    const store = makeStore();
    const before = snapshotLeadStages([]);
    store.leads = [{ ...store.leads[0], updatedAt: new Date().toISOString() }];
    const created = recordLeadStageEvents(store, before);
    expect(created).toHaveLength(1);
    expect(created[0]).toMatchObject({
      id: capiLeadStageKey("lead-1", "new"),
      eventId: "akarino:lead:lead-1:new",
      eventName: "Lead",
      leadId: "lead-1",
      stage: "new",
      status: "pending",
      attempts: 0,
    });
    expect(store.secrets.capiEvents).toHaveLength(1);
    expect(JSON.stringify(store.secrets.capiEvents)).not.toContain("Example.com");
  });

  it("enqueues only changed stages once and never resends a stage already recorded", () => {
    const store = makeStore();
    const beforeNew = snapshotLeadStages([]);
    // New lead at its initial raw stage: one event.
    expect(recordLeadStageEvents(store, beforeNew)).toHaveLength(1);
    const beforeQualified = snapshotLeadStages(store.leads);
    // No change: no event.
    expect(recordLeadStageEvents(store, beforeQualified)).toHaveLength(0);
    // Stage changes to qualified: one event.
    store.leads[0].qualification = "qualified";
    store.leads[0].updatedAt = new Date().toISOString();
    expect(recordLeadStageEvents(store, beforeQualified)).toHaveLength(1);
    // Same stage saved again: dedupe by lead + stage key.
    expect(recordLeadStageEvents(store, beforeQualified)).toHaveLength(0);
    // Moving back to a previously recorded stage is also skipped.
    const beforeBack = snapshotLeadStages(store.leads);
    store.leads[0].qualification = "new";
    expect(recordLeadStageEvents(store, beforeBack)).toHaveLength(0);
    expect(store.secrets.capiEvents).toHaveLength(2);
  });

  it("skips enqueueing when CAPI is not configured or the lead has no reachable customer info", () => {
    mocks.env.metaCapiAccessToken = "";
    const disabledStore = makeStore();
    const disabledBefore = snapshotLeadStages([]);
    expect(recordLeadStageEvents(disabledStore, disabledBefore)).toHaveLength(0);
    expect(disabledStore.secrets.capiEvents).toHaveLength(0);

    configureCapi();
    const store = makeStore();
    store.contacts[0].email = undefined;
    store.contacts[0].phone = undefined;
    const before = snapshotLeadStages([]);
    expect(recordLeadStageEvents(store, before)).toHaveLength(0);

    store.leads[0].metaLeadId = "1234567890123456";
    expect(recordLeadStageEvents(store, before)).toHaveLength(1);
  });
});

describe("Meta CAPI flush", () => {
  beforeEach(() => {
    mocks.store = makeStore();
    configureCapi();
    mocks.store.leads[0].qualification = "qualified";
    mocks.store.leads[0].updatedAt = new Date().toISOString();
    recordLeadStageEvents(mocks.store, new Map([["lead-1", "new"]]));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("sends pending events and marks them sent", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ events_received: 1, fbtrace_id: "trace-ok" }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const summary = await flushPendingCapiEvents();
    expect(summary).toEqual({ attempted: 1, sent: 1, failed: 0, skipped: 0 });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://graph.facebook.com/v27.0/1134165906136665/events?access_token=test-token");
    const body = JSON.parse(init.body);
    expect(body.test_event_code).toBeUndefined();
    expect(body.data[0]).toMatchObject({
      event_name: "QualifiedLead",
      action_source: "system_generated",
      user_data: { em: [sha256Hex("lead@example.com")], ph: [sha256Hex("201005550182")] },
      custom_data: { event_source: "crm", lead_event_source: "Akarino" },
    });
    expect(mocks.store.secrets.capiEvents?.[0]).toMatchObject({ status: "sent", attempts: 1, fbtraceId: "trace-ok" });
    // A second flush does not resend.
    expect(await flushPendingCapiEvents()).toEqual({ attempted: 0, sent: 0, failed: 0, skipped: 0 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("includes test_event_code when configured", async () => {
    mocks.env.metaCapiTestEventCode = "TEST123";
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ events_received: 1 }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await flushPendingCapiEvents();
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).test_event_code).toBe("TEST123");
  });

  it("records failures and retries them on the next flush", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: { message: "Service unavailable", code: 2 } }), { status: 503 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ events_received: 1, fbtrace_id: "trace-retry" }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await flushPendingCapiEvents()).toEqual({ attempted: 1, sent: 0, failed: 1, skipped: 0 });
    expect(mocks.store.secrets.capiEvents?.[0]).toMatchObject({ status: "failed", attempts: 1 });
    expect(mocks.store.secrets.capiEvents?.[0].error).toContain("Service unavailable");
    expect(await flushPendingCapiEvents()).toEqual({ attempted: 1, sent: 1, failed: 0, skipped: 0 });
    expect(mocks.store.secrets.capiEvents?.[0]).toMatchObject({ status: "sent", attempts: 2, fbtraceId: "trace-retry" });
  });

  it("skips events whose lead or customer information disappeared", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    mocks.store.leads = [];
    expect(await flushPendingCapiEvents()).toEqual({ attempted: 1, sent: 0, failed: 0, skipped: 1 });
    expect(mocks.store.secrets.capiEvents?.[0]).toMatchObject({ status: "skipped", error: "lead_not_found" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("does not send events locked by another in-flight flush", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const record = mocks.store.secrets.capiEvents![0];
    record.status = "sending";
    record.lockedAt = new Date().toISOString();
    expect(await flushPendingCapiEvents()).toEqual({ attempted: 0, sent: 0, failed: 0, skipped: 0 });
    expect(fetchMock).not.toHaveBeenCalled();
    // A stale lease is reclaimed.
    record.lockedAt = new Date(Date.now() - 10 * 60_000).toISOString();
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ events_received: 1 }), { status: 200 }));
    expect(await flushPendingCapiEvents()).toEqual({ attempted: 1, sent: 1, failed: 0, skipped: 0 });
  });

  it("does nothing when CAPI is not configured", async () => {
    mocks.env.metaCapiAccessToken = "";
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect(await flushPendingCapiEvents()).toEqual({ attempted: 0, sent: 0, failed: 0, skipped: 0 });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("lead stage outbox hook in the local store", () => {
  it("records an event when a transaction moves a lead to a new stage", async () => {
    configureCapi();
    const directory = mkdtempSync(path.join(tmpdir(), "akarino-capi-"));
    process.env.LOCAL_DATA_FILE = path.join(directory, "store.json");
    try {
      const { transactLocal } = await import("@/server/db/local-store");
      const result = await transactLocal((store) => {
        const lead = store.leads.find((item) => item.id === "lead-mai")!;
        lead.qualification = "won";
        lead.updatedAt = new Date().toISOString();
        return lead.id;
      });
      expect(result).toBe("lead-mai");
      const persisted = JSON.parse(readFileSync(process.env.LOCAL_DATA_FILE, "utf8")) as StoreData;
      const events = persisted.secrets.capiEvents || [];
      expect(events).toHaveLength(1);
      expect(events[0]).toMatchObject({ id: "lead-mai:won", leadId: "lead-mai", stage: "won", status: "pending", eventName: "ConvertedLead" });
    } finally {
      delete process.env.LOCAL_DATA_FILE;
      rmSync(directory, { recursive: true, force: true });
    }
  });
});
