import "server-only";
import { env } from "@/lib/env";
import { decryptToken } from "@/lib/encryption/token";
import { audit, id, now, readStore, transact } from "@/server/db/repository";
import { normalizeCapiPhone } from "./capi-payload";
import type { StoreData } from "@/server/db/types";

export interface MetaLeadgenEvent {
  leadgenId: string;
  pageId?: string;
  formId?: string;
  createdTime: number;
}

export interface LeadgenIngestResult {
  leadgenId: string;
  state: "processed" | "duplicate" | "failed";
  error?: string;
}

type LeadgenChangeValue = {
  leadgen_id?: string | number;
  page_id?: string | number;
  form_id?: string | number;
  adgroup_id?: string | number;
  created_time?: number;
};

type LeadgenBody = {
  object?: string;
  entry?: Array<{
    id?: string | number;
    time?: number;
    changes?: Array<{ field?: string; value?: LeadgenChangeValue }>;
  }>;
};

export function leadgenWebhookEventId(leadgenId: string): string {
  return `leadgen:${leadgenId}`;
}

// Extracts Instant Form (leadgen) submissions from a Meta webhook payload. The webhook only
// carries the leadgen_id; contact details are fetched from the Graph API during ingestion.
export function normalizeMetaLeadgen(payload: unknown): MetaLeadgenEvent[] {
  if (!payload || typeof payload !== "object") return [];
  const body = payload as LeadgenBody;
  if (body.object !== "page") return [];
  const events: MetaLeadgenEvent[] = [];
  const seen = new Set<string>();
  body.entry?.forEach((entry) => {
    entry.changes?.forEach((change) => {
      if (change.field !== "leadgen" && change.field !== "lead_gen_form") return;
      const leadgenId = String(change.value?.leadgen_id ?? "").trim();
      if (!leadgenId || seen.has(leadgenId)) return;
      seen.add(leadgenId);
      events.push({
        leadgenId,
        pageId: String(change.value?.page_id ?? entry.id ?? "") || undefined,
        formId: String(change.value?.form_id ?? "") || undefined,
        createdTime: Number.isFinite(change.value?.created_time) ? Number(change.value?.created_time) : Number(entry.time) || Math.floor(Date.now() / 1000),
      });
    });
  });
  return events;
}

function pageAccessToken(store: StoreData): string | undefined {
  const channel = store.channels.find((item) => (item.provider === "messenger" || item.provider === "instagram") && item.status === "connected")
    || store.channels.find((item) => item.provider === "messenger" || item.provider === "instagram");
  const encrypted = channel ? store.secrets.meta[channel.id]?.encryptedToken : undefined;
  return encrypted ? decryptToken(encrypted) : undefined;
}

// Fetches the submitted form fields for one leadgen_id. Requires the page token to carry the
// leads_retrieval permission; returns null when the lead cannot be read.
async function fetchLeadFields(leadgenId: string, accessToken: string): Promise<Record<string, string> | null> {
  try {
    const response = await fetch(
      `https://graph.facebook.com/${env.metaGraphVersion}/${encodeURIComponent(leadgenId)}?fields=created_time,field_data&access_token=${encodeURIComponent(accessToken)}`,
      { signal: AbortSignal.timeout(10_000) },
    );
    const payload = await response.json().catch(() => null) as { field_data?: Array<{ name?: string; values?: string[] }> } | null;
    if (!response.ok || !payload?.field_data) return null;
    const fields: Record<string, string> = {};
    for (const item of payload.field_data) {
      const name = item.name?.trim().toLowerCase();
      const value = item.values?.[0]?.trim();
      if (name && value && !(name in fields)) fields[name] = value;
    }
    return fields;
  } catch {
    return null;
  }
}

function phonesMatch(a: string, b: string): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  return a.length >= 9 && b.length >= 9 && a.slice(-9) === b.slice(-9);
}

/**
 * Ingests one Instant Form submission: fetches its fields with the connected page token, matches
 * or creates the contact, and attaches the Meta lead ID to their lead (creating the lead or a
 * placeholder conversation when needed). Idempotent per leadgen_id. The transact hook then queues
 * the CRM "Lead" conversion event automatically because metaLeadId satisfies CAPI matching.
 */
export async function ingestMetaLeadgen(event: MetaLeadgenEvent): Promise<LeadgenIngestResult> {
  const duplicate = (store: StoreData) => store.leads.some((lead) => lead.metaLeadId === event.leadgenId);
  const snapshot = await readStore();
  if (duplicate(snapshot)) return { leadgenId: event.leadgenId, state: "duplicate" };
  const accessToken = pageAccessToken(snapshot);
  if (!accessToken) return { leadgenId: event.leadgenId, state: "failed", error: "no_connected_page_token" };
  const fields = await fetchLeadFields(event.leadgenId, accessToken);
  if (!fields) return { leadgenId: event.leadgenId, state: "failed", error: "lead_fetch_failed" };

  const email = (fields.email || fields.work_email || "").trim().toLowerCase();
  const phone = normalizeCapiPhone(fields.phone_number || fields.phone || fields.mobile_number || "");
  const firstName = (fields.first_name || "").trim();
  const lastName = (fields.last_name || "").trim();
  const fullName = (fields.full_name || `${firstName} ${lastName}` || [firstName, lastName].filter(Boolean).join(" ")).trim();
  const createdAt = Number.isFinite(event.createdTime) ? new Date(event.createdTime * 1000).toISOString() : now();

  const result = await transact((store) => {
    if (duplicate(store)) return "duplicate" as const;
    let contact = store.contacts.find((item) => {
      if (email && item.email?.trim().toLowerCase() === email) return true;
      if (phone && phonesMatch(normalizeCapiPhone(item.phone || ""), phone)) return true;
      return false;
    });
    if (!contact) {
      contact = {
        id: id("contact"), organizationId: store.organization.id,
        name: fullName || `عميل نموذج ${event.leadgenId.slice(-6)}`,
        username: `leadgen-${event.leadgenId}`, consentToContact: true, avatarColor: "#79A99E", createdAt,
      };
      store.contacts.unshift(contact);
    }
    // Backfill missing contact details from the form submission.
    if (email && !contact.email) contact.email = email;
    if (fields.phone_number || fields.phone || fields.mobile_number) contact.phone = contact.phone || (fields.phone_number || fields.phone || fields.mobile_number);
    if (fullName && (!contact.name || contact.name.startsWith("عميل نموذج"))) contact.name = fullName;

    const existingLeads = store.leads.filter((item) => item.contactId === contact!.id)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const target = existingLeads.find((item) => !item.metaLeadId) || existingLeads[0];
    if (target) {
      target.metaLeadId = event.leadgenId;
      target.updatedAt = now();
      audit(store, { actorId: "system", action: "lead.meta_lead_attached", entityType: "lead", entityId: target.id, metadata: { leadgenId: event.leadgenId } });
      return "processed" as const;
    }

    // No existing lead: attach to the contact's latest conversation, or create a placeholder
    // conversation so the lead appears in the workspace like other CRM leads.
    let conversation = store.conversations
      .filter((item) => item.contactId === contact!.id)
      .sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt))[0];
    if (!conversation) {
      conversation = {
        id: id("conv"), organizationId: store.organization.id, contactId: contact.id,
        provider: "messenger", type: "private", externalThreadId: `leadgen:${event.leadgenId}`,
        status: "open", aiMode: "human", unread: 0, version: 0,
        lastMessageAt: createdAt, createdAt,
      };
      store.conversations.unshift(conversation);
    }
    store.leads.unshift({
      id: id("lead"), organizationId: store.organization.id, contactId: contact.id, conversationId: conversation.id,
      currency: "EGP", preferredAreas: [], qualification: "new", source: "messenger",
      metaLeadId: event.leadgenId, updatedAt: now(),
    });
    audit(store, { actorId: "system", action: "lead.meta_leadgen_ingested", entityType: "lead", entityId: store.leads[0].id, metadata: { leadgenId: event.leadgenId, formId: event.formId } });
    store.notifications.unshift({
      id: id("notice"), organizationId: store.organization.id, userId: conversation.assigneeId,
      title: "عميل محتمل جديد من نماذج Meta", detail: `${contact.name} — عبر Instant Form`, kind: "review",
      href: `/leads?lead=${store.leads[0].id}`, read: false, createdAt: now(),
    });
    return "processed" as const;
  });

  return result === "duplicate"
    ? { leadgenId: event.leadgenId, state: "duplicate" }
    : { leadgenId: event.leadgenId, state: "processed" };
}

export async function processMetaLeadgenEvents(events: MetaLeadgenEvent[]): Promise<LeadgenIngestResult[]> {
  const results: LeadgenIngestResult[] = [];
  for (const event of events) {
    try {
      results.push(await ingestMetaLeadgen(event));
    } catch (error) {
      results.push({ leadgenId: event.leadgenId, state: "failed", error: error instanceof Error ? error.message : "leadgen_processing_failed" });
    }
  }
  return results;
}