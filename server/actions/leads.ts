"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ACCESS_DENIED_MESSAGE, ASSIGN_DENIED_MESSAGE, assertConversationAccess, canAssignRecords, canMutateConversation, canMutateLead } from "@/server/auth/access";
import { recordLearningSignal, signalKindForStage } from "@/server/ai/learning";
import { requireUser } from "@/server/auth/session";
import { audit, id, now, requireRecord, transact } from "@/server/db/repository";
import { actionError, actionOk, type ActionResult } from "./result";

const leadSchema = z.object({
  intent: z.enum(["rent", "sale"]).optional(), budgetMin: z.coerce.number().nonnegative().optional(), budgetMax: z.coerce.number().nonnegative().optional(),
  bedrooms: z.coerce.number().int().min(0).max(50).optional(), preferredAreas: z.array(z.string()).max(10),
  timing: z.string().max(200).optional(), qualification: z.enum(["new", "qualifying", "qualified", "viewing", "won", "lost"]), assigneeId: z.string().min(1).optional(), followUpAt: z.string().datetime({ offset: true }).optional(), notes: z.string().max(3000).optional(),
  metaLeadId: z.string().regex(/^\d{15,17}$/, "معرّف عميل Meta يجب أن يتكون من ١٥ إلى ١٧ رقمًا.").optional(),
  metaFbc: z.string().regex(/^fb\.\d+\.\d+\.[A-Za-z0-9._-]+$/, "معرّف النقر (fbc) يجب أن يبدأ بصيغة fb.1.<timestamp>.<random>.").optional(),
}).refine((value) => value.budgetMin === undefined || value.budgetMax === undefined || value.budgetMin <= value.budgetMax, { message: "الحد الأدنى للميزانية يجب ألا يتجاوز الحد الأقصى." });

function appendHistory<T extends { assigneeId?: string; assignedBy?: string; assignedAt?: string; assignmentHistory?: Array<{ fromAssigneeId?: string; toAssigneeId?: string; assignedBy: string; assignedAt: string }> }>(
  record: T,
  toAssigneeId: string | undefined,
  assignedBy: string,
  timestamp: string,
): void {
  const fromAssigneeId = record.assigneeId;
  record.assigneeId = toAssigneeId;
  record.assignedBy = assignedBy;
  record.assignedAt = timestamp;
  const history = [...(record.assignmentHistory || []), { fromAssigneeId, toAssigneeId, assignedBy, assignedAt: timestamp }];
  record.assignmentHistory = history.slice(-50);
}

// Admin-only assignment action for leads. Keeps the linked conversation ownership in sync,
// records assignment metadata + history, and notifies the newly assigned Sales Agent.
export async function assignLeadAction(leadId: string, assigneeId: string | null): Promise<ActionResult> {
  try {
    const actor = await requireUser();
    if (!canAssignRecords(actor)) throw new Error(ASSIGN_DENIED_MESSAGE);
    const targetId = assigneeId?.trim() || "";
    const message = await transact((store) => {
      const lead = requireRecord(store.leads.find((item) => item.id === leadId), "العميل المحتمل");
      const contact = store.contacts.find((item) => item.id === lead.contactId);
      const conversation = store.conversations.find((item) => item.id === lead.conversationId);
      const timestamp = now();
      const previousAssigneeId = lead.assigneeId;
      if (!targetId) {
        if (!previousAssigneeId && !conversation?.assigneeId) return "العميل غير معيّن بالفعل.";
        appendHistory(lead, undefined, actor.id, timestamp);
        lead.updatedAt = timestamp;
        if (conversation) appendHistory(conversation, undefined, actor.id, timestamp);
        audit(store, { actorId: actor.id, action: "lead.unassigned", entityType: "lead", entityId: lead.id, metadata: { conversationId: lead.conversationId, previousAssigneeId } });
        return "أُلغي تعيين العميل وعاد إلى قائمة الإدارة المركزية.";
      }
      const assignee = requireRecord(store.users.find((item) => item.id === targetId && item.active), "مسؤول المبيعات");
      appendHistory(lead, assignee.id, actor.id, timestamp);
      lead.updatedAt = timestamp;
      if (conversation) appendHistory(conversation, assignee.id, actor.id, timestamp);
      if (previousAssigneeId !== assignee.id && assignee.id !== actor.id) {
        store.notifications.unshift({
          id: id("notice"),
          organizationId: store.organization.id,
          userId: assignee.id,
          title: "تم تعيين عميل محتمل جديد لك",
          detail: `${contact?.name || "عميل"} — بواسطة ${actor.name}`,
          kind: "review",
          href: `/leads?lead=${lead.id}`,
          read: false,
          createdAt: timestamp,
        });
      }
      audit(store, { actorId: actor.id, action: previousAssigneeId ? "lead.reassigned" : "lead.assigned", entityType: "lead", entityId: lead.id, metadata: { conversationId: lead.conversationId, previousAssigneeId, newAssigneeId: assignee.id, assigneeName: assignee.name } });
      return previousAssigneeId ? `أُعيد تعيين العميل إلى ${assignee.name}.` : `تم تعيين العميل إلى ${assignee.name}.`;
    });
    revalidatePath("/", "layout");
    return actionOk(message);
  } catch (error) { return actionError(error); }
}

export async function updateLeadAction(leadId: string, input: unknown): Promise<ActionResult> {
  try {
    const user = await requireUser();
    const values = leadSchema.parse(input);
    await transact((store) => {
      const lead = requireRecord(store.leads.find((item) => item.id === leadId), "العميل المحتمل");
      const conversation = requireRecord(store.conversations.find((item) => item.id === lead.conversationId), "المحادثة");
      assertConversationAccess(user, conversation);
      if (!canMutateLead(user, lead)) throw new Error(ACCESS_DENIED_MESSAGE);
      const requestedAssignee = values.assigneeId?.trim() || "";
      const currentAssignee = lead.assigneeId || "";
      // Only Admins can change ownership. Reject any non-admin attempt to assign or reassign.
      if (requestedAssignee !== currentAssignee) {
        if (!canAssignRecords(user)) throw new Error(ASSIGN_DENIED_MESSAGE);
      }
      const { assigneeId: _ignored, ...leadFields } = values;
      void _ignored;
      const previousStage = lead.qualification;
      Object.assign(lead, leadFields, { updatedAt: now() });
      if (lead.qualification !== previousStage) {
        recordLearningSignal(store, { kind: signalKindForStage(lead.qualification), leadId: lead.id, conversationId: lead.conversationId, value: lead.qualification, metadata: { previousStage }, actorId: user.id });
      }
      if (canAssignRecords(user) && requestedAssignee !== currentAssignee) {
        const timestamp = now();
        if (!requestedAssignee) {
          appendHistory(lead, undefined, user.id, timestamp);
          appendHistory(conversation, undefined, user.id, timestamp);
          audit(store, { actorId: user.id, action: "lead.unassigned", entityType: "lead", entityId: lead.id, metadata: { conversationId: lead.conversationId, previousAssigneeId: currentAssignee || undefined } });
        } else {
          const assignee = requireRecord(store.users.find((item) => item.id === requestedAssignee && item.active && item.role === "agent"), "مسؤول العميل النشط");
          appendHistory(lead, assignee.id, user.id, timestamp);
          appendHistory(conversation, assignee.id, user.id, timestamp);
          if (assignee.id !== user.id) {
            const contact = store.contacts.find((item) => item.id === lead.contactId);
            store.notifications.unshift({ id: id("notice"), organizationId: store.organization.id, userId: assignee.id, title: "تم تعيين عميل محتمل جديد لك", detail: `${contact?.name || "عميل"} — بواسطة ${user.name}`, kind: "review", href: `/leads?lead=${lead.id}`, read: false, createdAt: timestamp });
          }
          audit(store, { actorId: user.id, action: currentAssignee ? "lead.reassigned" : "lead.assigned", entityType: "lead", entityId: lead.id, metadata: { conversationId: lead.conversationId, previousAssigneeId: currentAssignee || undefined, newAssigneeId: assignee.id, assigneeName: assignee.name } });
        }
      }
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
      const leadIds = new Set(store.leads.filter((item) => item.contactId === contactId).map((item) => item.id));
      store.messages = store.messages.filter((item) => !conversationIds.includes(item.conversationId));
      store.drafts = store.drafts.filter((item) => !conversationIds.includes(item.conversationId));
      // Draft-linked feedback and conversation-linked manual feedback both go with the deletion.
      store.feedback = store.feedback.filter((item) => !draftIds.includes(item.draftId) && !(item.conversationId && conversationIds.includes(item.conversationId)));
      store.conversations = store.conversations.filter((item) => !conversationIds.includes(item.id));
      store.leads = store.leads.filter((item) => item.contactId !== contactId);
      store.appointments = store.appointments.filter((item) => item.contactId !== contactId);
      store.contacts = store.contacts.filter((item) => item.id !== contactId);
      // Outcome signals referencing the deleted lead or conversation are removed with the data.
      store.learningSignals = (store.learningSignals || []).filter((item) => !leadIds.has(item.leadId) && !(item.conversationId && conversationIds.includes(item.conversationId)));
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
      if (user.role !== "admin") {
        const ownsLead = store.leads.some((item) => item.contactId === contactId && canMutateLead(user, item));
        const ownsConv = store.conversations.some((item) => item.contactId === contactId && canMutateConversation(user, item));
        if (!ownsLead && !ownsConv) throw new Error(ACCESS_DENIED_MESSAGE);
      }
      Object.assign(contact, { name: input.name.trim(), phone: input.phone?.trim() || undefined, email: input.email?.trim() || undefined, consentToContact: input.consentToContact });
      audit(store, { actorId: user.id, action: "contact.updated", entityType: "contact", entityId: contactId, metadata: { consentToContact: input.consentToContact } });
    });
    revalidatePath("/inbox"); revalidatePath("/leads");
    return actionOk("تم تحديث بيانات التواصل والموافقة.");
  } catch (error) { return actionError(error); }
}
