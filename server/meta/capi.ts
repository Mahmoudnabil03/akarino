import "server-only";
import { env } from "@/lib/env";
import type { CapiEventRecord, Contact, Lead } from "@/server/db/types";
import { readStore, transact } from "@/server/db/repository";
import { buildCapiLeadEvent, postCapiEvent, splitCapiName, type CapiLeadEvent } from "./capi-payload";

const MAX_SEND_ATTEMPTS = 5;
const SEND_LOCK_MS = 5 * 60_000;
const FLUSH_BATCH_SIZE = 10;

export interface CapiFlushSummary {
  attempted: number;
  sent: number;
  failed: number;
  skipped: number;
}

interface CapiConfig {
  datasetId: string;
  accessToken: string;
  apiVersion: string;
  leadEventSource: string;
  testEventCode?: string;
}

function currentConfig(): CapiConfig | null {
  if (!env.metaCapiDatasetId || !env.metaCapiAccessToken) return null;
  return {
    datasetId: env.metaCapiDatasetId,
    accessToken: env.metaCapiAccessToken,
    apiVersion: env.metaCapiApiVersion,
    leadEventSource: env.metaCapiLeadEventSource,
    testEventCode: env.metaCapiTestEventCode || undefined,
  };
}

function isFlushable(event: CapiEventRecord, nowMs: number): boolean {
  if (event.status === "sent" || event.status === "skipped") return false;
  if (event.retryable === false) return false;
  if (event.attempts >= MAX_SEND_ATTEMPTS) return false;
  if (event.status === "sending") {
    const lockedAt = event.lockedAt ? Date.parse(event.lockedAt) : Number.NaN;
    return !Number.isFinite(lockedAt) || nowMs - lockedAt > SEND_LOCK_MS;
  }
  return event.status === "pending" || event.status === "failed";
}

interface CapiClaim {
  event: CapiEventRecord;
  lead?: Lead;
  contact?: Contact;
}

// Atomically claims one outbox event for sending. A short lease prevents concurrent requests
// (or the retry job) from sending the same event twice; stale leases are reclaimed after 5 min.
async function claimEvent(eventId: string): Promise<CapiClaim | null> {
  return transact((store) => {
    const event = (store.secrets.capiEvents || []).find((item) => item.id === eventId);
    if (!event) return null;
    if (event.status === "sent" || event.status === "skipped") return null;
    if (event.retryable === false) return null;
    if (event.attempts >= MAX_SEND_ATTEMPTS) return null;
    const timestamp = new Date().toISOString();
    if (event.status === "sending") {
      const lockedAt = event.lockedAt ? Date.parse(event.lockedAt) : Number.NaN;
      if (Number.isFinite(lockedAt) && Date.now() - lockedAt <= SEND_LOCK_MS) return null;
    }
    event.status = "sending";
    event.lockedAt = timestamp;
    event.attempts = (event.attempts || 0) + 1;
    event.updatedAt = timestamp;
    const lead = store.leads.find((item) => item.id === event.leadId);
    const contact = lead ? store.contacts.find((item) => item.id === lead.contactId) : undefined;
    return {
      event: structuredClone(event),
      lead: lead ? structuredClone(lead) : undefined,
      contact: contact ? structuredClone(contact) : undefined,
    };
  }, { skipCapiFlush: true });
}

async function finalizeEvent(eventId: string, patch: Partial<CapiEventRecord>): Promise<void> {
  await transact((store) => {
    const event = (store.secrets.capiEvents || []).find((item) => item.id === eventId);
    if (!event) return;
    Object.assign(event, patch, { updatedAt: new Date().toISOString() });
    if (patch.status !== "sending") event.lockedAt = undefined;
  }, { skipCapiFlush: true });
}

async function deliverEvent(eventId: string, config: CapiConfig): Promise<"sent" | "failed" | "skipped" | "busy"> {
  const claim = await claimEvent(eventId);
  if (!claim) return "busy";
  const { event, lead, contact } = claim;
  const payload: CapiLeadEvent | null = lead
    ? buildCapiLeadEvent({
        leadId: lead.id,
        stage: event.stage,
        eventTime: event.eventTime,
        eventName: event.eventName,
        leadEventSource: config.leadEventSource,
        email: contact?.email,
        phone: contact?.phone,
        metaLeadId: lead.metaLeadId,
        fbc: lead.metaFbc,
        ...splitCapiName(contact?.name || ""),
        eventId: event.eventId,
        contentName: event.contentName,
      })
    : null;
  if (!payload) {
    await finalizeEvent(eventId, {
      status: "skipped",
      error: lead ? "missing_customer_information" : "lead_not_found",
    });
    return "skipped";
  }
  const result = await postCapiEvent({
    datasetId: config.datasetId,
    accessToken: config.accessToken,
    apiVersion: config.apiVersion,
    testEventCode: config.testEventCode,
  }, payload);
  if (result.ok) {
    await finalizeEvent(eventId, {
      status: "sent",
      retryable: false,
      error: undefined,
      fbtraceId: result.fbtraceId,
      sentAt: new Date().toISOString(),
    });
    return "sent";
  }
  await finalizeEvent(eventId, {
    status: "failed",
    retryable: result.retryable,
    error: (result.error || "unknown_error").slice(0, 500),
  });
  return "failed";
}

/**
 * Sends pending/failed Conversion Leads CRM events to Meta. Called after every committed store
 * transaction (when configured) and by the scheduled internal job so transient failures retry.
 */
export async function flushPendingCapiEvents(): Promise<CapiFlushSummary> {
  const summary: CapiFlushSummary = { attempted: 0, sent: 0, failed: 0, skipped: 0 };
  const config = currentConfig();
  if (!config) return summary;
  const snapshot = await readStore();
  const nowMs = Date.now();
  const candidates = (snapshot.secrets.capiEvents || [])
    .filter((event) => isFlushable(event, nowMs))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .slice(0, FLUSH_BATCH_SIZE);
  for (const candidate of candidates) {
    try {
      const outcome = await deliverEvent(candidate.id, config);
      if (outcome === "busy") continue;
      summary.attempted += 1;
      summary[outcome] += 1;
    } catch (error) {
      summary.attempted += 1;
      summary.failed += 1;
      console.error("Meta CAPI delivery failed", error);
    }
  }
  return summary;
}
