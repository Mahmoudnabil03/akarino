import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { StoreData } from "@/server/db/types";
import { ingestMetaLeadgen, leadgenWebhookEventId, normalizeMetaLeadgen, processMetaLeadgenEvents } from "@/server/meta/leadgen";

const mocks = vi.hoisted(() => ({
  env: { metaGraphVersion: "v24.0" },
  store: undefined as unknown as StoreData,
  decrypt: (value: string) => value,
}));

vi.mock("@/lib/env", () => ({ env: mocks.env }));
vi.mock("@/lib/encryption/token", () => ({ decryptToken: (value: string) => mocks.decrypt(value) }));
vi.mock("@/server/db/repository", () => ({
  readStore: async () => structuredClone(mocks.store),
  transact: async (mutation: (store: StoreData) => unknown) => mutation(mocks.store),
  id: (prefix: string) => `${prefix}-test`,
  now: () => new Date().toISOString(),
  audit: () => undefined,
}));

function makeStore(overrides: Partial<StoreData> = {}): StoreData {
  return {
    revision: 1,
    organization: { id: "org-akarino" },
    channels: [{ id: "channel-1", provider: "messenger", status: "connected" }],
    contacts: [], conversations: [], messages: [], leads: [], drafts: [],
    notifications: [], auditLogs: [],
    secrets: { meta: { "channel-1": { encryptedToken: "page-token" } }, webhookEvents: [], capiEvents: [] },
    ...overrides,
  } as unknown as StoreData;
}

function leadgenPayload(leadgenId = "1234567890123456") {
  return {
    object: "page",
    entry: [{
      id: "page-900",
      time: 1766400000,
      changes: [{ field: "leadgen", value: { leadgen_id: leadgenId, page_id: "page-900", form_id: "form-1", created_time: 1766400000 } }],
    }],
  };
}

function graphResponse(fields: Record<string, string>) {
  return new Response(JSON.stringify({
    field_data: Object.entries(fields).map(([name, value]) => ({ name, values: [value] })),
  }), { status: 200 });
}

describe("Meta leadgen webhook normalization", () => {
  it("extracts Instant Form submissions from page leadgen changes", () => {
    const events = normalizeMetaLeadgen(leadgenPayload());
    expect(events).toEqual([{ leadgenId: "1234567890123456", pageId: "page-900", formId: "form-1", createdTime: 1766400000 }]);
    expect(leadgenWebhookEventId("1234567890123456")).toBe("leadgen:1234567890123456");
  });

  it("deduplicates repeated leadgen ids and ignores non-leadgen payloads", () => {
    const payload = leadgenPayload();
    (payload.entry![0].changes as Array<Record<string, unknown>>).push({ field: "leadgen", value: { leadgen_id: "1234567890123456" } });
    expect(normalizeMetaLeadgen(payload)).toHaveLength(1);
    expect(normalizeMetaLeadgen({ object: "page", entry: [{ changes: [{ field: "messages", value: {} }] }] })).toHaveLength(0);
    expect(normalizeMetaLeadgen({ object: "whatsapp_business_account" })).toHaveLength(0);
    expect(normalizeMetaLeadgen(null)).toHaveLength(0);
  });
});

describe("Meta leadgen ingestion", () => {
  beforeEach(() => {
    mocks.store = makeStore();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("fetches form fields, creates the contact, conversation and lead with the Meta lead id", async () => {
    const fetchMock = vi.fn().mockResolvedValue(graphResponse({
      full_name: "Maha Nabil", email: "Maha@Example.com", phone_number: "01005550182",
    }));
    vi.stubGlobal("fetch", fetchMock);
    const result = await ingestMetaLeadgen({ leadgenId: "1234567890123456", createdTime: 1766400000 });
    expect(result.state).toBe("processed");
    expect(fetchMock.mock.calls[0][0]).toContain("https://graph.facebook.com/v24.0/1234567890123456?fields=created_time,field_data");
    expect(mocks.store.leads).toHaveLength(1);
    expect(mocks.store.leads[0]).toMatchObject({ metaLeadId: "1234567890123456", qualification: "new", source: "messenger" });
    expect(mocks.store.contacts[0]).toMatchObject({ name: "Maha Nabil", email: "maha@example.com" });
    expect(mocks.store.conversations[0].externalThreadId).toBe("leadgen:1234567890123456");
    // Redelivery is idempotent.
    const again = await ingestMetaLeadgen({ leadgenId: "1234567890123456", createdTime: 1766400000 });
    expect(again.state).toBe("duplicate");
    expect(mocks.store.leads).toHaveLength(1);
  });

  it("attaches the Meta lead id to an existing lead matched by email", async () => {
    mocks.store.contacts = [{ id: "contact-1", name: "Existing", username: "existing", email: "maha@example.com", consentToContact: true } as StoreData["contacts"][number]];
    mocks.store.leads = [{ id: "lead-1", organizationId: "org-akarino", contactId: "contact-1", conversationId: "conv-1", qualification: "qualifying", source: "whatsapp", currency: "EGP", preferredAreas: [], updatedAt: "2026-12-01T00:00:00.000Z" } as StoreData["leads"][number]];
    mocks.store.conversations = [{ id: "conv-1", contactId: "contact-1", provider: "whatsapp", type: "private", externalThreadId: "wa-1", status: "open", aiMode: "supervised", unread: 0, version: 0, lastMessageAt: "2026-12-01T00:00:00.000Z", createdAt: "2026-12-01T00:00:00.000Z" } as StoreData["conversations"][number]];
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(graphResponse({ full_name: "Maha Nabil", email: "maha@example.com" })));
    const result = await ingestMetaLeadgen({ leadgenId: "999999999999999", createdTime: 1766400000 });
    expect(result.state).toBe("processed");
    expect(mocks.store.leads[0].metaLeadId).toBe("999999999999999");
    expect(mocks.store.leads).toHaveLength(1);
    expect(mocks.store.contacts).toHaveLength(1);
  });

  it("matches an existing contact by Egyptian phone number", async () => {
    mocks.store.contacts = [{ id: "contact-1", name: "Phone Only", username: "phone", phone: "+20 100 555 0182", consentToContact: true } as StoreData["contacts"][number]];
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(graphResponse({ full_name: "Phone Only", phone_number: "01005550182" })));
    const result = await ingestMetaLeadgen({ leadgenId: "111111111111111", createdTime: 1766400000 });
    expect(result.state).toBe("processed");
    expect(mocks.store.contacts).toHaveLength(1);
    expect(mocks.store.leads[0].contactId).toBe("contact-1");
  });

  it("fails cleanly without a connected page token or when the Graph fetch fails", async () => {
    mocks.store = makeStore({ channels: [], secrets: { meta: {}, webhookEvents: [], capiEvents: [] } } as unknown as StoreData);
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const noToken = await ingestMetaLeadgen({ leadgenId: "1234567890123456", createdTime: 1766400000 });
    expect(noToken).toMatchObject({ state: "failed", error: "no_connected_page_token" });
    expect(fetchMock).not.toHaveBeenCalled();

    mocks.store = makeStore();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: { message: "No access" } }), { status: 400 })));
    const failed = await ingestMetaLeadgen({ leadgenId: "1234567890123456", createdTime: 1766400000 });
    expect(failed).toMatchObject({ state: "failed", error: "lead_fetch_failed" });
    expect(mocks.store.leads).toHaveLength(0);
  });

  it("processMetaLeadgenEvents isolates per-event failures", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async (url: string) =>
      url.includes("broken-lead")
        ? new Response(JSON.stringify({ error: { message: "Invalid lead id" } }), { status: 400 })
        : graphResponse({ full_name: "A B", email: "a@b.com" })));
    const results = await processMetaLeadgenEvents([
      { leadgenId: "1234567890123456", createdTime: 1766400000 },
      { leadgenId: "broken-lead", createdTime: 1766400000 },
    ]);
    expect(results.map((item) => item.state)).toEqual(["processed", "failed"]);
  });
});