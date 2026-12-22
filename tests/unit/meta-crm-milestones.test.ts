import { describe, expect, it, vi } from "vitest";
import type { StoreData } from "@/server/db/types";
import { CAPI_STAGE_NAMES, recordCapiBusinessEvents, snapshotCapiBusinessState } from "@/server/meta/capi-outbox";
import { buildCapiLeadEvent } from "@/server/meta/capi-payload";

vi.mock("@/lib/env", () => ({ env: { metaCapiDatasetId: "123", metaCapiAccessToken: "test" } }));

function fixture(): StoreData {
  const time = new Date().toISOString();
  return {
    leads: [{ id: "lead", contactId: "contact", conversationId: "conv", source: "messenger", qualification: "new", updatedAt: time }],
    contacts: [{ id: "contact", email: "lead@example.com" }], conversations: [{ id: "conv", contactId: "contact", provider: "messenger" }],
    messages: [], appointments: [], officeVisits: [], secrets: { capiEvents: [] },
  } as unknown as StoreData;
}

describe("CRM conversion milestones", () => {
  it("names each stage distinctly and queues customer contact and confirmed bookings once", () => {
    const store = fixture(); const before = snapshotCapiBusinessState(store); const time = new Date().toISOString();
    store.leads[0].qualification = "qualified";
    store.messages.push({ id: "msg", conversationId: "conv", direction: "incoming", kind: "text", createdAt: time } as StoreData["messages"][number]);
    store.appointments.push({ id: "view", contactId: "contact", conversationId: "conv", status: "confirmed", updatedAt: time } as StoreData["appointments"][number]);
    store.officeVisits = [{ id: "office", contactId: "contact", conversationId: "conv", status: "confirmed", updatedAt: time } as NonNullable<StoreData["officeVisits"]>[number]];
    const events = recordCapiBusinessEvents(store, before);
    expect(events.map(event => event.eventName).sort()).toEqual(["Contact", "QualifiedLead", "Schedule", "Schedule"]);
    expect(CAPI_STAGE_NAMES.won).toBe("ConvertedLead");
    expect(recordCapiBusinessEvents(store, before)).toHaveLength(0);
  });

  it("records completion without counting cancellation or rescheduling as another booking", () => {
    const store = fixture(); const time = new Date().toISOString();
    store.appointments = [{ id: "view", contactId: "contact", conversationId: "conv", status: "confirmed", updatedAt: time } as StoreData["appointments"][number]];
    const before = snapshotCapiBusinessState(store);
    store.appointments[0].status = "completed";
    expect(recordCapiBusinessEvents(store, before).map(event => event.eventName)).toEqual(["PropertyViewingCompleted"]);
    const completed = snapshotCapiBusinessState(store);
    store.appointments[0].status = "cancelled";
    expect(recordCapiBusinessEvents(store, completed)).toHaveLength(0);
  });

  it("includes only the generic appointment category in the event payload", () => {
    const payload = buildCapiLeadEvent({ leadId: "lead", stage: "viewing", eventTime: 123, eventName: "Schedule", email: "lead@example.com", contentName: "Property viewing" });
    expect(payload?.custom_data).toEqual({ event_source: "crm", lead_event_source: "Akarino", content_name: "Property viewing" });
  });
});
