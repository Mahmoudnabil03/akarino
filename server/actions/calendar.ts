"use server";

import { revalidatePath } from "next/cache";
import { appointmentInputSchema } from "@/lib/validation/schemas";
import { recordLearningSignal, signalKindForStage } from "@/server/ai/learning";
import { requireUser } from "@/server/auth/session";
import { findAppointmentConflict, validateAppointmentWindow } from "@/server/calendar/conflicts";
import { synchronizeGoogleAppointment } from "@/server/calendar/google";
import { audit, id, now, requireRecord, transact } from "@/server/db/repository";
import { assertAppointmentAccess, assertConversationAccess } from "@/server/auth/access";
import type { AppointmentStatus } from "@/server/db/types";
import { actionError, type ActionResult } from "./result";
import { officeAgentConflict } from "@/lib/office-reminders";

function refresh(): void { revalidatePath("/calendar"); revalidatePath("/today"); revalidatePath("/leads"); }

export async function saveAppointmentAction(input: unknown, appointmentId?: string): Promise<ActionResult> {
  try {
    const user = await requireUser();
    const values = appointmentInputSchema.parse(input);
    validateAppointmentWindow(values.start, values.end);
    const savedId = await transact((store) => {
      const listing = requireRecord(store.listings.find((item) => item.id === values.listingId), "الوحدة");
      if (listing.status !== "available") throw new Error("لا يمكن حجز معاينة لوحدة غير متاحة.");
      requireRecord(store.contacts.find((item) => item.id === values.contactId), "العميل");
      requireRecord(store.users.find((item) => item.id === values.agentId && item.active), "مسؤول المعاينة");
      if (user.role !== "admin" && values.agentId !== user.id) throw new Error("لا يمكنك حفظ معاينة لمسؤول آخر.");
      if (officeAgentConflict(values.agentId, values.start, values.end, store.officeVisits || [], [])) {
        throw new Error("يتعارض الموعد مع زيارة مكتب للمسؤول.");
      }
      if (values.conversationId) {
        const conversation = requireRecord(store.conversations.find((item) => item.id === values.conversationId), "المحادثة");
        assertConversationAccess(user, conversation);
      }
      const conflict = findAppointmentConflict(store.appointments, { ...values, status: "confirmed" }, appointmentId);
      if (conflict) throw new Error(`الموعد يتعارض مع معاينة مؤكدة لنفس المسؤول أو الوحدة في ${new Date(conflict.start).toLocaleTimeString("ar-EG", { hour: "numeric", minute: "2-digit" })}.`);
      if (appointmentId) {
        const appointment = requireRecord(store.appointments.find((item) => item.id === appointmentId), "المعاينة");
        assertAppointmentAccess(user, appointment);
        if (appointment.status === "cancelled") throw new Error("أنشئ معاينة جديدة بدلًا من تعديل معاينة ملغاة.");
        Object.assign(appointment, values, { status: "confirmed" as const, syncStatus: "pending" as const, syncError: undefined, updatedAt: now() });
        audit(store, { actorId: user.id, action: "appointment.rescheduled", entityType: "appointment", entityId: appointment.id, metadata: { start: values.start, agentId: values.agentId } });
        return appointment.id;
      }
      const appointment = { id: id("apt"), organizationId: store.organization.id, ...values, timezone: store.organization.timezone, status: "confirmed" as const, syncStatus: "pending" as const, createdAt: now(), updatedAt: now() };
      store.appointments.unshift(appointment);
      const lead = store.leads.find((item) => item.conversationId === values.conversationId || item.contactId === values.contactId);
      if (lead) {
        const previousStage = lead.qualification;
        lead.qualification = "viewing"; lead.updatedAt = now();
        if (previousStage !== "viewing") recordLearningSignal(store, { kind: signalKindForStage("viewing"), leadId: lead.id, conversationId: lead.conversationId, value: "viewing", metadata: { previousStage, appointmentId: appointment.id }, actorId: user.id });
      }
      store.notifications.unshift({ id: id("notice"), organizationId: store.organization.id, title: "تم تأكيد معاينة جديدة", detail: `${listing.title} — ${new Date(values.start).toLocaleString("ar-EG")}`, kind: "appointment", href: `/calendar?appointment=${appointment.id}`, read: false, createdAt: now() });
      audit(store, { actorId: user.id, action: "appointment.confirmed", entityType: "appointment", entityId: appointment.id, metadata: { start: values.start, agentId: values.agentId, listingId: values.listingId } });
      return appointment.id;
    });
    const sync = await synchronizeGoogleAppointment(savedId);
    refresh();
    return { ok: true, message: sync.synced ? "تم تأكيد المعاينة ومزامنتها مع Google." : `تم تأكيد المعاينة في عقارينو. ${sync.message}`, id: savedId };
  } catch (error) { return actionError(error); }
}

export async function setAppointmentStatusAction(appointmentId: string, status: AppointmentStatus): Promise<ActionResult> {
  try {
    const user = await requireUser();
    if (!["proposed", "confirmed", "completed", "cancelled"].includes(status)) throw new Error("حالة المعاينة غير صالحة.");
    await transact((store) => {
      const appointment = requireRecord(store.appointments.find((item) => item.id === appointmentId), "المعاينة");
      assertAppointmentAccess(user, appointment);
      if (status === "confirmed") {
        if (officeAgentConflict(appointment.agentId, appointment.start, appointment.end, store.officeVisits || [], [])) {
          throw new Error("يتعارض الموعد مع زيارة مكتب للمسؤول.");
        }
        const conflict = findAppointmentConflict(store.appointments, { ...appointment, status }, appointmentId);
        if (conflict) throw new Error("لا يمكن تأكيد المعاينة بسبب تعارض مع موعد آخر.");
      }
      appointment.status = status; appointment.syncStatus = "pending"; appointment.updatedAt = now(); appointment.syncError = undefined;
      if (status === "completed") {
        const lead = store.leads.find((item) => item.contactId === appointment.contactId || item.conversationId === appointment.conversationId);
        if (lead) recordLearningSignal(store, { kind: "appointment_completed", leadId: lead.id, conversationId: appointment.conversationId, value: appointment.listingId, metadata: { appointmentId: appointment.id }, actorId: user.id });
      }
      audit(store, { actorId: user.id, action: `appointment.${status}`, entityType: "appointment", entityId: appointmentId, metadata: {} });
    });
    const sync = await synchronizeGoogleAppointment(appointmentId);
    refresh();
    return { ok: true, message: status === "cancelled" ? `تم إلغاء المعاينة. ${sync.message}` : status === "completed" ? "تم تسجيل إتمام المعاينة." : "تم تحديث حالة المعاينة." };
  } catch (error) { return actionError(error); }
}

export async function retryCalendarSyncAction(appointmentId: string): Promise<ActionResult> {
  try {
    const user = await requireUser();
    await transact((store) => {
      const appointment = requireRecord(store.appointments.find((item) => item.id === appointmentId), "المعاينة");
      assertAppointmentAccess(user, appointment);
    });
    const result = await synchronizeGoogleAppointment(appointmentId);
    await transact((store) => {
      const appointment = requireRecord(store.appointments.find((item) => item.id === appointmentId), "المعاينة");
      assertAppointmentAccess(user, appointment);
      audit(store, { actorId: user.id, action: "appointment.sync_retried", entityType: "appointment", entityId: appointmentId, metadata: { success: result.synced } });
    });
    refresh();
    return { ok: result.synced, message: result.message };
  } catch (error) { return actionError(error); }
}
