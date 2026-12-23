import "server-only";
import { env, hasGoogle } from "@/lib/env";
import { decryptToken, encryptToken } from "@/lib/encryption/token";
import { now, readStore, transact } from "@/server/db/repository";
import type { StoreData } from "@/server/db/types";

export const googleScopes = [
  "openid", "email", "https://www.googleapis.com/auth/calendar.events", "https://www.googleapis.com/auth/calendar.readonly", "https://www.googleapis.com/auth/youtube.force-ssl",
];

// Every viewing synced to Google Calendar carries a 24-hour reminder so the assigned
// agent is alerted before the appointment even if they are away from Akarino.
export const GOOGLE_VIEWING_REMINDER_MINUTES = 24 * 60;
export const GOOGLE_VIEWING_REMINDERS = {
  useDefault: false,
  overrides: [
    { method: "popup" as const, minutes: GOOGLE_VIEWING_REMINDER_MINUTES },
    { method: "email" as const, minutes: GOOGLE_VIEWING_REMINDER_MINUTES },
  ],
};

type GoogleTokens = {
  access_token?: string | null;
  refresh_token?: string | null;
  expiry_date?: number | null;
  expires_in?: number;
  token_type?: string;
  scope?: string;
  id_token?: string | null;
};

type GoogleCalendarEvent = { id?: string };
type GoogleFreeBusy = { calendars?: Record<string, { busy?: Array<{ start?: string; end?: string }> }> };

export class GoogleApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "GoogleApiError";
    this.status = status;
  }
}

async function googleError(response: Response, fallback: string): Promise<never> {
  const payload = await response.json().catch(() => undefined) as { error?: { message?: string } | string; error_description?: string } | undefined;
  const detail = typeof payload?.error === "string" ? payload.error : payload?.error?.message || payload?.error_description;
  throw new GoogleApiError(detail || `${fallback} (${response.status})`, response.status);
}

export function isGoogleAuthFailure(message: string): boolean {
  return [
    /invalid_grant/i,
    /invalid_token/i,
    /unauthorized/i,
    /expired or revoked/i,
    /authentication/i,
    /credential/i,
    /token.*(refresh|expired|invalid|revok)/i,
    /(refresh|expired|invalid|revok).*token/i,
    /تعذر تحديث رمز Google/i,
  ].some((pattern) => pattern.test(message));
}

export function buildGoogleAppointmentEvent(input: {
  appointmentId: string;
  start: string;
  end: string;
  timezone: string;
  listingTitle?: string;
  listingCode?: string;
  contactName?: string;
}) {
  return {
    summary: `معاينة: ${input.listingTitle || "وحدة عقارية"}`,
    description: `موعد مُدار من عقارينو\nالعميل: ${input.contactName || "عميل"}\nكود الوحدة: ${input.listingCode || ""}\nرقم المعاينة: ${input.appointmentId}`,
    start: { dateTime: input.start, timeZone: input.timezone },
    end: { dateTime: input.end, timeZone: input.timezone },
    reminders: GOOGLE_VIEWING_REMINDERS,
    extendedProperties: { private: { akarinoAppointmentId: input.appointmentId } },
  };
}

class GoogleOAuthClient {
  credentials: GoogleTokens = {};

  generateAuthUrl(options: { access_type: string; prompt: string; scope: string[]; state: string; include_granted_scopes: boolean }): string {
    const query = new URLSearchParams({
      client_id: env.googleClientId,
      redirect_uri: env.googleRedirect,
      response_type: "code",
      access_type: options.access_type,
      prompt: options.prompt,
      scope: options.scope.join(" "),
      state: options.state,
      include_granted_scopes: String(options.include_granted_scopes),
    });
    return `https://accounts.google.com/o/oauth2/v2/auth?${query.toString()}`;
  }

  setCredentials(tokens: GoogleTokens): void {
    this.credentials = { ...this.credentials, ...tokens };
  }

  async getToken(code: string): Promise<{ tokens: GoogleTokens }> {
    const response = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: env.googleClientId,
        client_secret: env.googleClientSecret,
        redirect_uri: env.googleRedirect,
        grant_type: "authorization_code",
      }),
      signal: AbortSignal.timeout(12_000),
    });
    if (!response.ok) await googleError(response, "Google token exchange failed");
    const tokens = await response.json() as GoogleTokens;
    if (tokens.expires_in && !tokens.expiry_date) tokens.expiry_date = Date.now() + tokens.expires_in * 1000;
    this.setCredentials(tokens);
    return { tokens };
  }

  async getAccessToken(): Promise<{ token?: string | null }> {
    if (this.credentials.access_token && (!this.credentials.expiry_date || this.credentials.expiry_date > Date.now() + 60_000)) {
      return { token: this.credentials.access_token };
    }
    if (!this.credentials.refresh_token) return { token: undefined };
    const response = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: env.googleClientId,
        client_secret: env.googleClientSecret,
        refresh_token: this.credentials.refresh_token,
        grant_type: "refresh_token",
      }),
      signal: AbortSignal.timeout(12_000),
    });
    if (!response.ok) await googleError(response, "Google token refresh failed");
    const tokens = await response.json() as GoogleTokens;
    if (tokens.expires_in) tokens.expiry_date = Date.now() + tokens.expires_in * 1000;
    this.setCredentials(tokens);
    return { token: tokens.access_token };
  }
}

function createCalendarClient(client: GoogleOAuthClient) {
  async function request<T>(path: string, options: { method?: string; body?: unknown; query?: Record<string, string | number | boolean | undefined> } = {}): Promise<T> {
    const { token } = await client.getAccessToken();
    if (!token) throw new Error("تعذر تحديث رمز Google. أعد ربط الحساب.");
    const url = new URL(`https://www.googleapis.com/calendar/v3${path}`);
    Object.entries(options.query || {}).forEach(([key, value]) => { if (value !== undefined) url.searchParams.set(key, String(value)); });
    const response = await fetch(url, {
      method: options.method || "GET",
      headers: { Authorization: `Bearer ${token}`, ...(options.body !== undefined ? { "Content-Type": "application/json" } : {}) },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: AbortSignal.timeout(12_000),
    });
    if (!response.ok) await googleError(response, "Google Calendar request failed");
    if (response.status === 204) return undefined as T;
    return response.json() as Promise<T>;
  }
  const eventPath = (calendarId: string, eventId?: string) => `/calendars/${encodeURIComponent(calendarId)}/events${eventId ? `/${encodeURIComponent(eventId)}` : ""}`;
  return {
    freebusy: { query: async ({ requestBody }: { requestBody: unknown }) => ({ data: await request<GoogleFreeBusy>("/freeBusy", { method: "POST", body: requestBody }) }) },
    events: {
      delete: async ({ calendarId, eventId }: { calendarId: string; eventId: string }) => {
        try {
          await request<void>(eventPath(calendarId, eventId), { method: "DELETE" });
        } catch (error) {
          // A cancelled/deleted event or one that lived in a previous calendar is already clean.
          if (!(error instanceof GoogleApiError) || error.status !== 404) throw error;
        }
      },
      patch: async ({ calendarId, eventId, requestBody }: { calendarId: string; eventId: string; requestBody: unknown }) => ({ data: await request<GoogleCalendarEvent>(eventPath(calendarId, eventId), { method: "PATCH", body: requestBody }) }),
      insert: async ({ calendarId, requestBody }: { calendarId: string; requestBody: unknown }) => ({ data: await request<GoogleCalendarEvent>(eventPath(calendarId), { method: "POST", body: requestBody }) }),
      list: async ({ calendarId, privateExtendedProperty, singleEvents, maxResults }: { calendarId: string; privateExtendedProperty: string[]; singleEvents: boolean; maxResults: number }) => {
        const data = await request<{ items?: GoogleCalendarEvent[] }>(eventPath(calendarId), { query: { privateExtendedProperty: privateExtendedProperty[0], singleEvents, maxResults } });
        return { data };
      },
    },
  };
}

export function createGoogleOAuthClient() {
  if (!hasGoogle) throw new Error("بيانات Google OAuth أو مفتاح تشفير الرموز غير مكتملة.");
  return new GoogleOAuthClient();
}

function credentialsFor(store: StoreData, userId: string) {
  const encrypted = store.secrets.google[userId];
  if (!encrypted?.encryptedRefreshToken) return undefined;
  return {
    refreshToken: decryptToken(encrypted.encryptedRefreshToken),
    accessToken: encrypted.encryptedAccessToken ? decryptToken(encrypted.encryptedAccessToken) : undefined,
    expiryDate: encrypted.expiryDate,
  };
}

function persistRefreshedCredentials(store: StoreData, userId: string, client: GoogleOAuthClient | undefined, previousExpiry?: number) {
  const secret = store.secrets.google[userId];
  const accessToken = client?.credentials.access_token;
  const expiryDate = client?.credentials.expiry_date || undefined;
  if (!secret || !accessToken || !expiryDate || expiryDate === previousExpiry) return;
  secret.encryptedAccessToken = encryptToken(accessToken);
  secret.expiryDate = expiryDate;
}

export async function getValidGoogleAccessToken(userId: string): Promise<string | undefined> {
  const store = await readStore();
  const credentials = credentialsFor(store, userId);
  if (!credentials) return undefined;
  const client = createGoogleOAuthClient();
  client.setCredentials({ refresh_token: credentials.refreshToken, access_token: credentials.accessToken, expiry_date: credentials.expiryDate });
  const response = await client.getAccessToken();
  if (!response.token) throw new Error("تعذر تحديث رمز Google. أعد ربط الحساب.");
  await transact((current) => {
    const secret = current.secrets.google[userId];
    if (secret) { secret.encryptedAccessToken = encryptToken(response.token!); secret.expiryDate = client.credentials.expiry_date || undefined; }
  });
  return response.token;
}

// Picks the Google account that should act on a YouTube conversation. Prefer the account
// already mapped to the comment's channel, then the acting reviewer, then any connected account.
export function selectYouTubeAccountUserId(store: StoreData, externalAccountId: string | undefined, preferredUserId: string): string | undefined {
  const connected = store.calendarConnections
    .filter((item) => item.provider === "google" && item.status === "connected" && Boolean(store.secrets.google[item.userId]?.encryptedRefreshToken))
    .sort((a, b) => (b.lastSyncAt || "").localeCompare(a.lastSyncAt || ""));
  if (externalAccountId) {
    const matched = connected.find((item) => item.youtubeChannelId === externalAccountId);
    if (matched) return matched.userId;
  }
  const preferred = connected.find((item) => item.userId === preferredUserId);
  if (preferred) return preferred.userId;
  return connected[0]?.userId;
}

export async function getValidYouTubeAccessToken(externalAccountId: string | undefined, preferredUserId: string): Promise<string | undefined> {
  const store = await readStore();
  const ownerId = selectYouTubeAccountUserId(store, externalAccountId, preferredUserId);
  if (!ownerId) return undefined;
  return getValidGoogleAccessToken(ownerId);
}

export async function deleteGoogleCalendarEvents(userId: string, calendarId: string, eventIds: string[]): Promise<void> {
  const uniqueIds = [...new Set(eventIds.filter(Boolean))];
  if (!uniqueIds.length || !calendarId) return;
  const snapshot = await readStore();
  const credentials = credentialsFor(snapshot, userId);
  if (!credentials) return;
  try {
    const client = createGoogleOAuthClient();
    client.setCredentials({ refresh_token: credentials.refreshToken, access_token: credentials.accessToken, expiry_date: credentials.expiryDate });
    const calendar = createCalendarClient(client);
    for (const eventId of uniqueIds) {
      try {
        await calendar.events.delete({ calendarId, eventId });
      } catch (error) {
        console.error("Google event cleanup failed", error instanceof Error ? error.message : error);
      }
    }
  } catch (error) {
    console.error("Google event cleanup could not start", error instanceof Error ? error.message : error);
  }
}

export async function synchronizeGoogleAppointmentsForUser(userId: string): Promise<{ attempted: number; synced: number; failed: number }> {
  const snapshot = await readStore();
  const appointmentIds = snapshot.appointments
    .filter((item) => item.agentId === userId && (item.status === "confirmed" || item.status === "proposed"))
    .map((item) => item.id);
  let synced = 0;
  for (const appointmentId of appointmentIds) {
    try {
      const result = await synchronizeGoogleAppointment(appointmentId);
      if (result.synced) synced += 1;
    } catch {
      // synchronizeGoogleAppointment records failures on the appointment; keep syncing the rest.
    }
  }
  return { attempted: appointmentIds.length, synced, failed: appointmentIds.length - synced };
}

export async function synchronizeGoogleAppointment(appointmentId: string): Promise<{ synced: boolean; message: string }> {
  const snapshot = await readStore();
  const appointment = snapshot.appointments.find((item) => item.id === appointmentId);
  if (!appointment) return { synced: false, message: "المعاينة غير موجودة." };
  const connection = snapshot.calendarConnections.find((item) => item.userId === appointment.agentId && item.provider === "google" && item.status === "connected");
  if (!connection) {
    await transact((store) => {
      const current = store.appointments.find((item) => item.id === appointmentId);
      if (current) { current.syncStatus = "not_connected"; current.syncError = "تقويم مسؤول المعاينة غير متصل؛ الموعد محفوظ في عقارينو فقط."; current.updatedAt = now(); }
    });
    return { synced: false, message: "حُفظت المعاينة محليًا. اربط تقويم المسؤول للمزامنة." };
  }
  const credentials = credentialsFor(snapshot, appointment.agentId);
  if (!credentials) return { synced: false, message: "رمز Google غير متاح؛ أعد ربط الحساب." };
  let client: GoogleOAuthClient | undefined;
  try {
    client = createGoogleOAuthClient();
    client.setCredentials({ refresh_token: credentials.refreshToken, access_token: credentials.accessToken, expiry_date: credentials.expiryDate });
    const calendar = createCalendarClient(client);
    const contact = snapshot.contacts.find((item) => item.id === appointment.contactId);
    const listing = snapshot.listings.find((item) => item.id === appointment.listingId);
    if (appointment.status === "cancelled") {
      if (appointment.googleEventId) await calendar.events.delete({ calendarId: connection.calendarId, eventId: appointment.googleEventId });
    } else {
      if (appointment.status === "confirmed") {
        const freeBusy = await calendar.freebusy.query({ requestBody: { timeMin: appointment.start, timeMax: appointment.end, timeZone: appointment.timezone, items: [{ id: connection.calendarId }] } });
        const busy = freeBusy.data.calendars?.[connection.calendarId]?.busy || [];
        const appointmentStart = new Date(appointment.start).getTime();
        const appointmentEnd = new Date(appointment.end).getTime();
        const externalConflict = busy.some((slot) => {
          if (!slot.start || !slot.end) return false;
          const slotStart = new Date(slot.start).getTime();
          const slotEnd = new Date(slot.end).getTime();
          if (appointment.googleEventId && slotStart === appointmentStart && slotEnd === appointmentEnd) return false;
          return appointmentStart < slotEnd && appointmentEnd > slotStart;
        });
        if (externalConflict) {
          await transact((store) => {
            persistRefreshedCredentials(store, appointment.agentId, client, credentials.expiryDate);
            const current = store.appointments.find((item) => item.id === appointmentId);
            if (current) { current.syncStatus = "conflict"; current.syncError = "تقويم Google يحتوي على موعد متعارض. اختر وقتًا آخر."; current.updatedAt = now(); }
          });
          return { synced: false, message: "يوجد تعارض في تقويم Google؛ لم يُنشأ حدث جديد." };
        }
      }
      const requestBody = buildGoogleAppointmentEvent({
        appointmentId: appointment.id,
        start: appointment.start,
        end: appointment.end,
        timezone: appointment.timezone,
        listingTitle: listing?.title,
        listingCode: listing?.externalId,
        contactName: contact?.name,
      });
      let eventId = appointment.googleEventId;
      if (eventId) {
        try {
          await calendar.events.patch({ calendarId: connection.calendarId, eventId, requestBody });
        } catch (error) {
          // The stored event may belong to a previously selected/deleted calendar; recreate it in the current one.
          if (error instanceof GoogleApiError && error.status === 404) eventId = undefined;
          else throw error;
        }
      }
      if (!eventId) {
        const existing = await calendar.events.list({ calendarId: connection.calendarId, privateExtendedProperty: [`akarinoAppointmentId=${appointment.id}`], singleEvents: true, maxResults: 1 });
        eventId = existing.data.items?.[0]?.id || undefined;
        if (eventId) {
          await calendar.events.patch({ calendarId: connection.calendarId, eventId, requestBody });
        } else {
          const created = await calendar.events.insert({ calendarId: connection.calendarId, requestBody });
          eventId = created.data.id || undefined;
        }
      }
      if (!eventId) throw new Error("لم يُرجع Google معرف الحدث.");
      await transact((store) => {
        persistRefreshedCredentials(store, appointment.agentId, client, credentials.expiryDate);
        const current = store.appointments.find((item) => item.id === appointmentId);
        if (current) { current.googleEventId = eventId; current.syncStatus = "synced"; current.syncError = undefined; current.updatedAt = now(); }
      });
      return { synced: true, message: "تمت مزامنة المعاينة مع تقويم Google." };
    }
    await transact((store) => {
      persistRefreshedCredentials(store, appointment.agentId, client, credentials.expiryDate);
      const current = store.appointments.find((item) => item.id === appointmentId);
      if (current) { current.syncStatus = "synced"; current.syncError = undefined; current.googleEventId = undefined; current.updatedAt = now(); }
    });
    return { synced: true, message: "تم تحديث إلغاء المعاينة في Google." };
  } catch (error) {
    const message = error instanceof Error ? error.message : "فشل اتصال Google";
    await transact((store) => {
      persistRefreshedCredentials(store, appointment.agentId, client, credentials.expiryDate);
      const current = store.appointments.find((item) => item.id === appointmentId);
      if (current) { current.syncStatus = "failed"; current.syncError = message; current.updatedAt = now(); }
      const currentConnection = store.calendarConnections.find((item) => item.id === connection.id);
      if (currentConnection && isGoogleAuthFailure(message)) currentConnection.status = "expired";
    });
    return { synced: false, message: `حُفظت المعاينة في عقارينو لكن فشلت مزامنة Google: ${message}` };
  }
}
