import "server-only";
import { google } from "googleapis";
import { env, hasGoogle } from "@/lib/env";
import { decryptToken, encryptToken } from "@/lib/encryption/token";
import { now, readStore, transact } from "@/server/db/repository";
import type { StoreData } from "@/server/db/types";

export const googleScopes = [
  "openid", "email", "https://www.googleapis.com/auth/calendar.events", "https://www.googleapis.com/auth/calendar.readonly", "https://www.googleapis.com/auth/youtube.force-ssl",
];

export function createGoogleOAuthClient() {
  if (!hasGoogle) throw new Error("بيانات Google OAuth أو مفتاح تشفير الرموز غير مكتملة.");
  return new google.auth.OAuth2(env.googleClientId, env.googleClientSecret, env.googleRedirect);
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
    const calendar = google.calendar({ version: "v3", auth: client });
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
