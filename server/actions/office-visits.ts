"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { recordLearningSignal } from "@/server/ai/learning";
import { requireUser } from "@/server/auth/session";
import { audit, id, now, requireRecord, transact } from "@/server/db/repository";
import { actionError, actionOk, type ActionResult } from "./result";
import { officeAgentConflict, officeVisitEnd } from "@/lib/office-reminders";

const inputSchema = z.object({
  contactId: z.string().min(1), agentId: z.string().min(1), conversationId: z.string().optional(),
  location: z.string().trim().min(1).max(200), start: z.string().datetime(),
  durationMinutes: z.number().int().min(15).max(240).default(30),
  notes: z.string().trim().max(2000).optional(),
});

export async function saveOfficeVisitAction(input: unknown, visitId?: string): Promise<ActionResult> {
  try {
    const user = await requireUser();
    const values = inputSchema.parse(input);
    await transact(store => {
      requireRecord(store.contacts.find(item => item.id === values.contactId), "العميل");
      requireRecord(store.users.find(item => item.id === values.agentId && item.active), "المسؤول");
      const conversationId = store.conversations.find(item => item.id === values.conversationId && item.contactId === values.contactId)?.id;
      const visits = store.officeVisits ||= [];
      const existing = visitId ? requireRecord(visits.find(item => item.id === visitId), "الزيارة") : undefined;
      if (existing && existing.status !== "confirmed") throw new Error("لا يمكن تعديل زيارة مغلقة.");
      if (officeAgentConflict(values.agentId, values.start, officeVisitEnd(values), visits, store.appointments, visitId)) {
        throw new Error("يتعارض وقت زيارة المكتب مع موعد آخر للمسؤول.");
      }
      const timestamp = now();
      const savedId = existing?.id || id("office");
      if (existing) Object.assign(existing, values, { conversationId, updatedAt: timestamp });
      else visits.push({ ...values, conversationId, id: savedId, organizationId: store.organization.id, status: "confirmed", createdAt: timestamp, updatedAt: timestamp });
      audit(store, { actorId: user.id, action: "office_visit.saved", entityType: "office_visit", entityId: savedId, metadata: { agentId: values.agentId, start: values.start } });
    });
    revalidatePath("/calendar"); revalidatePath("/today");
    return actionOk("تم حفظ زيارة المكتب وسيظهر تذكير صباحي للمسؤول.");
  } catch (error) { return actionError(error); }
}

export async function closeOfficeVisitAction(visitId: string, status: "completed" | "cancelled"): Promise<ActionResult> {
  try {
    const user = await requireUser();
    if (status !== "completed" && status !== "cancelled") throw new Error("حالة الزيارة غير صالحة.");
    await transact(store => {
      const visit = requireRecord(store.officeVisits?.find(item => item.id === visitId), "الزيارة");
      visit.status = status; visit.updatedAt = now();
      if (status === "completed") {
        const lead = store.leads.find(item => item.contactId === visit.contactId || (visit.conversationId && item.conversationId === visit.conversationId));
        if (lead) recordLearningSignal(store, { kind: "office_visit_completed", leadId: lead.id, conversationId: visit.conversationId, value: visit.start, metadata: { visitId: visit.id }, actorId: user.id });
      }
      audit(store, { actorId: user.id, action: `office_visit.${status}`, entityType: "office_visit", entityId: visit.id, metadata: {} });
    });
    revalidatePath("/calendar"); revalidatePath("/today");
    return actionOk("تم تحديث زيارة المكتب.");
  } catch (error) { return actionError(error); }
}
