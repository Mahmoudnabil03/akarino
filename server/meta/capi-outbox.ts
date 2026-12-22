import { env } from "@/lib/env";
import type { AppState, CapiEventRecord, Lead, StoreData } from "@/server/db/types";
import { leadStageEventId, normalizeCapiPhone } from "./capi-payload";
import { CAPI_STAGE_NAMES } from "@/lib/meta-crm-events";
export { CAPI_STAGE_NAMES } from "@/lib/meta-crm-events";

const MAX_STORED_CAPI_EVENTS = 5000;
const MAX_EVENT_AGE_SECONDS = 7 * 24 * 60 * 60;
const MAX_CLOCK_SKEW_SECONDS = 5 * 60;

export function hasCapiConfiguration(): boolean {
  return Boolean(env.metaCapiDatasetId && env.metaCapiAccessToken);
}

export function capiLeadStageKey(leadId: string, stage: Lead["qualification"]): string {
  return `${leadId}:${stage}`;
}

export function snapshotLeadStages(leads: Lead[]): Map<string, Lead["qualification"]> {
  return new Map(leads.map((lead) => [lead.id, lead.qualification]));
}

function eventTimeForLead(lead: Lead, nowMs: number): number {
  const nowSeconds = Math.floor(nowMs / 1000);
  const parsed = lead.updatedAt ? Date.parse(lead.updatedAt) : Number.NaN;
  if (Number.isFinite(parsed)) {
    const seconds = Math.floor(parsed / 1000);
    if (seconds <= nowSeconds + MAX_CLOCK_SKEW_SECONDS && seconds >= nowSeconds - MAX_EVENT_AGE_SECONDS) {
      return seconds;
    }
  }
  return nowSeconds;
}

function hasReachableCustomerInfo(store: StoreData, lead: Lead): boolean {
  const metaLeadId = lead.metaLeadId?.trim() || "";
  if (/^\d{15,17}$/.test(metaLeadId)) return true;
  const contact = store.contacts.find((item) => item.id === lead.contactId);
  const email = contact?.email?.trim() || "";
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return true;
  const phone = contact?.phone ? normalizeCapiPhone(contact.phone) : "";
  return phone.length >= 8;
}

/**
 * Records one pending Meta CAPI event for every lead created or moved to a new qualification
 * inside the current transaction. Keys are deterministic per lead + stage, so repeated saves,
 * retried transactions and revisits to a previously sent stage never enqueue or send duplicates.
 * Records contain no customer PII, only the internal lead id and stage.
 */
export function recordLeadStageEvents(store: StoreData, before: Map<string, Lead["qualification"]>): CapiEventRecord[] {
  if (!hasCapiConfiguration()) return [];
  const existing = store.secrets.capiEvents || [];
  const existingIds = new Set(existing.map((event) => event.id));
  const timestamp = new Date().toISOString();
  const nowMs = Date.now();
  const created: CapiEventRecord[] = [];

  for (const lead of store.leads) {
    if (lead.source === "simulator") continue;
    const previous = before.get(lead.id);
    if (previous === lead.qualification) continue;
    const id = capiLeadStageKey(lead.id, lead.qualification);
    if (existingIds.has(id)) continue;
    if (!hasReachableCustomerInfo(store, lead)) continue;
    created.push({
      id,
      eventId: leadStageEventId(lead.id, lead.qualification),
      eventName: CAPI_STAGE_NAMES[lead.qualification],
      leadId: lead.id,
      stage: lead.qualification,
      eventTime: eventTimeForLead(lead, nowMs),
      status: "pending",
      attempts: 0,
      createdAt: timestamp,
      updatedAt: timestamp,
    });
    existingIds.add(id);
  }

  if (created.length) {
    store.secrets.capiEvents = [...created.reverse(), ...existing].slice(0, MAX_STORED_CAPI_EVENTS);
  }
  return created;
}

export interface CapiBusinessSnapshot {
  stages: Map<string, Lead["qualification"]>;
  metaLeadIds: Map<string, string | undefined>;
  appointments: Map<string, string>;
  officeVisits: Map<string, string>;
  incomingMessages: Set<string>;
}

export function snapshotCapiBusinessState(store: AppState): CapiBusinessSnapshot {
  return {
    stages: snapshotLeadStages(store.leads),
    metaLeadIds: new Map(store.leads.map(item => [item.id, item.metaLeadId])),
    appointments: new Map(store.appointments.map(item => [item.id, item.status])),
    officeVisits: new Map((store.officeVisits || []).map(item => [item.id, item.status])),
    incomingMessages: new Set(store.messages.filter(item => item.direction === "incoming" && item.kind === "text").map(item => item.id)),
  };
}

/** Queue real customer milestones alongside stage changes in the same transaction. */
export function recordCapiBusinessEvents(store: StoreData, before: CapiBusinessSnapshot): CapiEventRecord[] {
  if (!hasCapiConfiguration()) return [];
  const stages = new Map(before.stages);
  for (const lead of store.leads) {
    // A previously unmatched lead can become reportable when its Instant Form ID is added.
    if (!before.metaLeadIds.get(lead.id) && /^\d{15,17}$/.test(lead.metaLeadId || "")) stages.delete(lead.id);
  }
  const created = recordLeadStageEvents(store, stages);
  const existing = store.secrets.capiEvents || [];
  const ids = new Set(existing.map(item => item.id));
  const additional: CapiEventRecord[] = [];
  const timestamp = new Date().toISOString();
  const enqueue = (lead: Lead | undefined, key: string, eventName: string, occurredAt: string, contentName?: string) => {
    if (!lead || lead.source === "simulator" || !hasReachableCustomerInfo(store, lead) || ids.has(key)) return;
    const seconds = Math.floor(Date.parse(occurredAt) / 1000);
    const nowSeconds = Math.floor(Date.now() / 1000);
    // Meta's CRM events must reflect the actual occurrence and fall within its upload window.
    if (!Number.isFinite(seconds) || seconds < nowSeconds - MAX_EVENT_AGE_SECONDS || seconds > nowSeconds + MAX_CLOCK_SKEW_SECONDS) return;
    ids.add(key);
    additional.push({ id: key, eventId: `akarino:${key}`, eventName, contentName, leadId: lead.id, stage: lead.qualification,
      eventTime: seconds, status: "pending", attempts: 0, createdAt: timestamp, updatedAt: timestamp });
  };
  const linkedLead = (conversationId: string | undefined, contactId: string): Lead | undefined => {
    const exact = conversationId ? store.leads.find(item => item.conversationId === conversationId) : undefined;
    if (exact) return exact;
    const matches = store.leads.filter(item => item.contactId === contactId);
    return matches.length === 1 ? matches[0] : undefined;
  };
  for (const message of store.messages) {
    if (message.direction !== "incoming" || message.kind !== "text" || before.incomingMessages.has(message.id)) continue;
    const conversation = store.conversations.find(item => item.id === message.conversationId);
    if (!conversation || conversation.provider === "simulator") continue;
    const lead = linkedLead(conversation.id, conversation.contactId);
    if (lead) enqueue(lead, `contact:${lead.id}`, "Contact", message.createdAt);
  }
  for (const appointment of store.appointments) {
    const previous = before.appointments.get(appointment.id);
    if (previous === appointment.status || (appointment.status !== "confirmed" && appointment.status !== "completed")) continue;
    const lead = linkedLead(appointment.conversationId, appointment.contactId);
    const milestone = appointment.status === "confirmed" ? "scheduled" : "completed";
    enqueue(lead, `viewing:${appointment.id}:${milestone}`, milestone === "scheduled" ? "Schedule" : "PropertyViewingCompleted", appointment.updatedAt, "Property viewing");
  }
  for (const visit of store.officeVisits || []) {
    const previous = before.officeVisits.get(visit.id);
    if (previous === visit.status || (visit.status !== "confirmed" && visit.status !== "completed")) continue;
    const lead = linkedLead(visit.conversationId, visit.contactId);
    const milestone = visit.status === "confirmed" ? "scheduled" : "completed";
    enqueue(lead, `office:${visit.id}:${milestone}`, milestone === "scheduled" ? "Schedule" : "OfficeVisitCompleted", visit.updatedAt, "Office visit");
  }
  if (additional.length) store.secrets.capiEvents = [...additional.reverse(), ...existing].slice(0, MAX_STORED_CAPI_EVENTS);
  return [...created, ...additional];
}
