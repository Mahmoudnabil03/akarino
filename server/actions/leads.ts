"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/server/auth/session";
import { assertConversationAccess } from "@/server/auth/access";
import { audit, now, requireRecord, transact } from "@/server/db/repository";
import { actionError, actionOk, type ActionResult } from "./result";

const leadSchema = z.object({
  intent: z.enum(["rent", "sale"]).optional(), budgetMin: z.coerce.number().nonnegative().optional(), budgetMax: z.coerce.number().nonnegative().optional(),
  bedrooms: z.coerce.number().int().min(0).max(50).optional(), preferredAreas: z.array(z.string()).max(10),
  timing: z.string().max(200).optional(), qualification: z.enum(["new", "qualifying", "qualified", "viewing", "won", "lost"]), assigneeId: z.string().min(1).optional(), followUpAt: z.string().datetime({ offset: true }).optional(), notes: z.string().max(3000).optional(),
}).refine((value) => value.budgetMin === undefined || value.budgetMax === undefined || value.budgetMin <= value.budgetMax, { message: "الحد الأدنى للميزانية يجب ألا يتجاوز الحد الأقصى." });

export async function updateLeadAction(leadId: string, input: unknown): Promise<ActionResult> {
  try {
    const user = await requireUser();
    const values = leadSchema.parse(input);
    await transact((store) => {
      const lead = requireRecord(store.leads.find((item) => item.id === leadId), "العميل المحتمل");
      const conversation = requireRecord(store.conversations.find((item) => item.id === lead.conversationId), "المحادثة");
      assertConversationAccess(user, conversation);
      if (values.assigneeId !== undefined) {
        if (values.assigneeId !== lead.assigneeId && user.role !== "admin") throw new Error("تغيير مسؤول العميل متاح لمدير النظام فقط.");
        if (values.assigneeId !== lead.assigneeId) {
          requireRecord(store.users.find((item) => item.id === values.assigneeId && item.active && item.role === "agent"), "مسؤول العميل النشط");
          lead.assignedAt = values.assigneeId ? now() : undefined;
        }
      }
      Object.assign(lead, values, { updatedAt: now() });
      audit(store, { actorId: user.id, action: "lead.updated", entityType: "lead", entityId: leadId, metadata: { qualification: values.qualification } });
    });
    revalidatePath("/leads"); revalidatePath("/inbox"); revalidatePath("/today");
    return actionOk("تم حفظ بيانات العميل المحتمل.");
  } catch (error) { return actionError(error); }
}

export async function deleteContactDataAction(contactId: string, confirmation: string): Promise<ActionResult> {
  try {
    const user = await requireUser(["admin"]);
    await transact((store) => {
      const contact = requireRecord(store.contacts.find((item) => item.id === contactId), "جهة الاتصال");
      const conversation = store.conversations.find((item) => item.contactId === contactId);
      if (conversation) assertConversationAccess(user, conversation);
      if (confirmation !== contact.name) throw new Error("اكتب اسم العميل كاملًا لتأكيد حذف بياناته.");
      const conversationIds = store.conversations.filter((item) => item.contactId === contactId).map((item) => item.id);
      const draftIds = store.drafts.filter((item) => conversationIds.includes(item.conversationId)).map((item) => item.id);
      store.messages = store.messages.filter((item) => !conversationIds.includes(item.conversationId));
      store.drafts = store.drafts.filter((item) => !conversationIds.includes(item.conversationId));
      store.feedback = store.feedback.filter((item) => !draftIds.includes(item.draftId));
      store.conversations = store.conversations.filter((item) => !conversationIds.includes(item.id));
      store.leads = store.leads.filter((item) => item.contactId !== contactId);
      store.appointments = store.appointments.filter((item) => item.contactId !== contactId);
      store.contacts = store.contacts.filter((item) => item.id !== contactId);
      audit(store, { actorId: user.id, action: "privacy.contact_data_deleted", entityType: "contact", entityId: contactId, metadata: { conversationsRemoved: conversationIds.length } });
    });
    revalidatePath("/", "layout"); return actionOk("حُذفت رسائل العميل وملفاته ومواعيده، وحُوفظ على سجل تدقيق غير شخصي للعملية.");
  } catch (error) { return actionError(error); }
}

export async function updateContactAction(contactId: string, input: { name: string; phone?: string; email?: string; consentToContact: boolean }): Promise<ActionResult> {
  try {
    const user = await requireUser();
    if (!input.name.trim()) throw new Error("اسم العميل مطلوب.");
    if (input.email && !z.string().email().safeParse(input.email).success) throw new Error("البريد الإلكتروني غير صالح.");
    await transact((store) => {
      const contact = requireRecord(store.contacts.find((item) => item.id === contactId), "جهة الاتصال");
      Object.assign(contact, { name: input.name.trim(), phone: input.phone?.trim() || undefined, email: input.email?.trim() || undefined, consentToContact: input.consentToContact });
      audit(store, { actorId: user.id, action: "contact.updated", entityType: "contact", entityId: contactId, metadata: { consentToContact: input.consentToContact } });
    });
    revalidatePath("/inbox"); revalidatePath("/leads");
    return actionOk("تم تحديث بيانات التواصل والموافقة.");
  } catch (error) { return actionError(error); }
}
