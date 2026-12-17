import "server-only";
import { env, hasGoogle } from "@/lib/env";
import { decryptToken, encryptToken } from "@/lib/encryption/token";
import { now, readStore, transact } from "@/server/db/repository";
import type { StoreData } from "@/server/db/types";

export const googleScopes = [
  "openid", "email", "https://www.googleapis.com/auth/calendar.events", "https://www.googleapis.com/auth/calendar.readonly", "https://www.googleapis.com/auth/youtube.force-ssl",
];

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

async function googleError(response: Response, fallback: string): Promise<never> {
  const payload = await response.json().catch(() => undefined) as { error?: { message?: string } | string; error_description?: string } | undefined;
  const detail = typeof payload?.error === "string" ? payload.error : payload?.error?.message || payload?.error_description;
  throw new Error(detail || `${fallback} (${response.status})`);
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
    this.setCredentials(tokens);
    return { tokens };
  }

  async getAccessToken(): Promise<{ token?: string | null }> {
    if (this.credentials.access_token && (!this.credentials.expiry_date || this.credentials.expiry_date > Date.now() + 60_000)) {
      return { token: this.credentials.access_token };
    }
    if (!this.credentials.refresh_token) return { token: this.credentials.access_token };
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
      delete: async ({ calendarId, eventId }: { calendarId: string; eventId: string }) => request<void>(eventPath(calendarId, eventId), { method: "DELETE" }),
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

export async function synchronizeGoogleAppointment(appointmentId: string): Promise<{ synced: boolean; message: string }> {
  const snapshot = await readStore();
  const appointment = snapshot.appointments.find((item) => item.id === appointmentId);
  if (!appointment) return { synced: false, message: "المعاينة غير موجودة." };
  const connection = snapshot.calendarConnections.find((item) => item.userId === appointment.agentId && item.status === "connected");
  if (!connection) {
    await transact((store) => {
      const current = store.appointments.find((item) => item.id === appointmentId);
      if (current) { current.syncStatus = "not_connected"; current.syncError = "تقويم مسؤول المعاينة غير متصل؛ الموعد محفوظ في عقارينو فقط."; current.updatedAt = now(); }
    });
    return { synced: false, message: "حُفظت المعاينة محليًا. اربط تقويم المسؤول للمزامنة." };
  }
  const credentials = credentialsFor(snapshot, appointment.agentId);
  if (!credentials) return { synced: false, message: "رمز Google غير متاح؛ أعد ربط الحساب." };
  try {
    const client = createGoogleOAuthClient();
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
        const externalConflict = busy.some((slot) => {
          if (!slot.start || !slot.end) return false;
          if (appointment.googleEventId && slot.start === appointment.start && slot.end === appointment.end) return false;
          return new Date(appointment.start) < new Date(slot.end) && new Date(appointment.end) > new Date(slot.start);
        });
        if (externalConflict) {
          await transact((store) => {
            const current = store.appointments.find((item) => item.id === appointmentId);
            if (current) { current.syncStatus = "conflict"; current.syncError = "تقويم Google يحتوي على موعد متعارض. اختر وقتًا آخر."; current.updatedAt = now(); }
          });
          return { synced: false, message: "يوجد تعارض في تقويم Google؛ لم يُنشأ حدث جديد." };
        }
      }
      const requestBody = {
        summary: `معاينة: ${listing?.title || "وحدة عقارية"}`,
        description: `موعد مُدار من عقارينو\nالعميل: ${contact?.name || "عميل"}\nكود الوحدة: ${listing?.externalId || ""}\nرقم المعاينة: ${appointment.id}`,
        start: { dateTime: appointment.start, timeZone: appointment.timezone }, end: { dateTime: appointment.end, timeZone: appointment.timezone },
        extendedProperties: { private: { akarinoAppointmentId: appointment.id } },
      };
      let eventId = appointment.googleEventId;
      if (eventId) await calendar.events.patch({ calendarId: connection.calendarId, eventId, requestBody });
      else {
        const existing = await calendar.events.list({ calendarId: connection.calendarId, privateExtendedProperty: [`akarinoAppointmentId=${appointment.id}`], singleEvents: true, maxResults: 1 });
        eventId = existing.data.items?.[0]?.id || undefined;
        if (!eventId) {
          const created = await calendar.events.insert({ calendarId: connection.calendarId, requestBody });
          eventId = created.data.id || undefined;
        } else await calendar.events.patch({ calendarId: connection.calendarId, eventId, requestBody });
      }
      if (!eventId) throw new Error("لم يُرجع Google معرف الحدث.");
      await transact((store) => {
        const current = store.appointments.find((item) => item.id === appointmentId);
        if (current) { current.googleEventId = eventId; current.syncStatus = "synced"; current.syncError = undefined; current.updatedAt = now(); }
      });
      return { synced: true, message: "تمت مزامنة المعاينة مع تقويم Google." };
    }
    await transact((store) => {
      const current = store.appointments.find((item) => item.id === appointmentId);
      if (current) { current.syncStatus = "synced"; current.syncError = undefined; current.updatedAt = now(); }
    });
    return { synced: true, message: "تم تحديث إلغاء المعاينة في Google." };
  } catch (error) {
    const message = error instanceof Error ? error.message : "فشل اتصال Google";
    await transact((store) => {
      const current = store.appointments.find((item) => item.id === appointmentId);
      if (current) { current.syncStatus = "failed"; current.syncError = message; current.updatedAt = now(); }
      const currentConnection = store.calendarConnections.find((item) => item.id === connection.id);
      if (currentConnection && /auth|credential|token/i.test(message)) currentConnection.status = "expired";
    });
    return { synced: false, message: `حُفظت المعاينة في عقارينو لكن فشلت مزامنة Google: ${message}` };
  }
}
