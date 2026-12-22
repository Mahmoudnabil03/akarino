import { env } from "@/lib/env";
import type { CapiEventRecord, Lead, StoreData } from "@/server/db/types";
import { CAPI_LEAD_EVENT_NAME, leadStageEventId, normalizeCapiPhone } from "./capi-payload";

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
    const previous = before.get(lead.id);
    if (previous === lead.qualification) continue;
    const id = capiLeadStageKey(lead.id, lead.qualification);
    if (existingIds.has(id)) continue;
    if (!hasReachableCustomerInfo(store, lead)) continue;
    created.push({
      id,
      eventId: leadStageEventId(lead.id, lead.qualification),
      eventName: CAPI_LEAD_EVENT_NAME,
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
