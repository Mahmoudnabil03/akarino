import { createHash } from "node:crypto";

export const DEFAULT_CAPI_API_VERSION = "v27.0";
export const CAPI_LEAD_EVENT_NAME = "Lead";
export const DEFAULT_CAPI_LEAD_EVENT_SOURCE = "Akarino";

export interface CapiLeadEventInput {
  leadId: string;
  stage: string;
  eventTime: number;
  eventName?: string;
  leadEventSource?: string;
  email?: string;
  phone?: string;
  metaLeadId?: string;
  eventId?: string;
  contentName?: string;
  fbc?: string;
  firstName?: string;
  lastName?: string;
}

export interface CapiLeadEvent {
  event_name: string;
  event_time: number;
  action_source: "system_generated";
  event_id: string;
  user_data: {
    lead_id?: string;
    em?: string[];
    ph?: string[];
    fbc?: string;
    fn?: string[];
    ln?: string[];
  };
  custom_data: {
    event_source: "crm";
    lead_event_source: string;
    content_name?: string;
  };
}

export interface CapiSendConfig {
  datasetId: string;
  accessToken: string;
  apiVersion?: string;
  testEventCode?: string;
}

export interface CapiSendResult {
  ok: boolean;
  eventsReceived?: number;
  fbtraceId?: string;
  error?: string;
  retryable: boolean;
  status?: number;
}

export function leadStageEventId(leadId: string, stage: string): string {
  return `akarino:lead:${leadId}:${stage}`;
}

// Meta requires emails to be trimmed and lowercased before hashing.
export function normalizeCapiEmail(email: string): string {
  return email.trim().toLowerCase();
}

// Meta requires phone numbers to contain digits only with no leading zeros and with a country
// code. Akarino is Egypt-based, so local Egyptian mobile numbers (01XXXXXXXXX) get the 20 country
// code inserted before the leading zero is removed.
export function normalizeCapiPhone(phone: string): string {
  let digits = phone.replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (/^01\d{9}$/.test(digits)) return `20${digits.slice(1)}`;
  return digits.replace(/^0+/, "");
}

export function sha256Hex(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

function isPlausibleEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function isPlausiblePhone(phone: string): boolean {
  return phone.length >= 8;
}

function isValidMetaLeadId(leadId: string): boolean {
  return /^\d{15,17}$/.test(leadId);
}

// Meta click IDs (fbc cookie values) look like "fb.1.<timestamp>.<random>" and are sent as-is;
// only customer contact information is hashed.
function isValidClickId(fbc: string): boolean {
  return /^fb\.\d+\.\d+\.[A-Za-z0-9._-]+$/.test(fbc);
}

// Meta requires first/last names to be trimmed, lowercased and hashed like email/phone.
export function normalizeCapiName(name: string): string {
  return name.trim().toLowerCase();
}

/**
 * Splits a full contact name into first and last name for the optional fn/ln hashed parameters.
 * Single-word names only produce a first name, which Meta treats as acceptable.
 */
export function splitCapiName(fullName: string): { firstName?: string; lastName?: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return {};
  if (parts.length === 1) return { firstName: parts[0] };
  return { firstName: parts[0], lastName: parts.slice(1).join(" ") };
}

/**
 * Builds one Conversion Leads CRM event. Returns null when no usable customer information is
 * available because Meta requires at least one customer information parameter per event.
 */
export function buildCapiLeadEvent(input: CapiLeadEventInput): CapiLeadEvent | null {
  const userData: CapiLeadEvent["user_data"] = {};
  const metaLeadId = input.metaLeadId?.trim() || "";
  if (metaLeadId && isValidMetaLeadId(metaLeadId)) userData.lead_id = metaLeadId;

  const email = input.email ? normalizeCapiEmail(input.email) : "";
  if (email && isPlausibleEmail(email)) userData.em = [sha256Hex(email)];

  const phone = input.phone ? normalizeCapiPhone(input.phone) : "";
  if (phone && isPlausiblePhone(phone)) userData.ph = [sha256Hex(phone)];

  const fbc = input.fbc?.trim() || "";
  if (fbc && isValidClickId(fbc)) userData.fbc = fbc;

  const firstName = input.firstName ? normalizeCapiName(input.firstName) : "";
  if (firstName) userData.fn = [sha256Hex(firstName)];
  const lastName = input.lastName ? normalizeCapiName(input.lastName) : "";
  if (lastName) userData.ln = [sha256Hex(lastName)];

  if (!userData.lead_id && !userData.em && !userData.ph) return null;

  const eventTime = Number.isFinite(input.eventTime)
    ? Math.floor(input.eventTime)
    : Math.floor(Date.now() / 1000);

  return {
    event_name: input.eventName || CAPI_LEAD_EVENT_NAME,
    event_time: eventTime,
    action_source: "system_generated",
    event_id: input.eventId || leadStageEventId(input.leadId, input.stage),
    user_data: userData,
    custom_data: {
      event_source: "crm",
      lead_event_source: input.leadEventSource || DEFAULT_CAPI_LEAD_EVENT_SOURCE,
      ...(input.contentName ? { content_name: input.contentName } : {}),
    },
  };
}

export function capiEventsEndpoint(config: Pick<CapiSendConfig, "datasetId" | "accessToken" | "apiVersion">): string {
  const version = config.apiVersion || DEFAULT_CAPI_API_VERSION;
  return `https://graph.facebook.com/${encodeURIComponent(version)}/${encodeURIComponent(config.datasetId)}/events?access_token=${encodeURIComponent(config.accessToken)}`;
}

export async function postCapiEvent(config: CapiSendConfig, event: CapiLeadEvent): Promise<CapiSendResult> {
  const body: Record<string, unknown> = { data: [event] };
  if (config.testEventCode) body.test_event_code = config.testEventCode;
  try {
    const response = await fetch(capiEventsEndpoint(config), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });
    const payload = await response.json().catch(() => null) as {
      events_received?: number;
      fbtrace_id?: string;
      error?: { message?: string; code?: number; error_subcode?: number; fbtrace_id?: string; is_transient?: boolean };
    } | null;
    if (!response.ok || payload?.error) {
      const message = payload?.error?.message || `Meta CAPI request failed with HTTP ${response.status}`;
      const detail = payload?.error?.code
        ? ` (code ${payload.error.code}${payload.error.error_subcode ? `/${payload.error.error_subcode}` : ""})`
        : "";
      return {
        ok: false,
        error: `${message}${detail}`,
        fbtraceId: payload?.fbtrace_id || payload?.error?.fbtrace_id,
        retryable: response.status >= 500 || response.status === 429 || Boolean(payload?.error?.is_transient),
        status: response.status,
      };
    }
    if (!payload?.events_received) return { ok: false, error: "Meta did not confirm receipt of the event", retryable: true, status: response.status };
    return {
      ok: true,
      eventsReceived: payload?.events_received ?? 0,
      fbtraceId: payload?.fbtrace_id,
      retryable: false,
      status: response.status,
    };
  } catch (error) {
    const timedOut = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
    return {
      ok: false,
      error: timedOut
        ? "Meta CAPI request timed out"
        : `Meta CAPI request failed: ${error instanceof Error ? error.message : "network error"}`,
      retryable: true,
    };
  }
}
