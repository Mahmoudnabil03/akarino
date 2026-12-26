"use server";

import { revalidatePath } from "next/cache";
import { env } from "@/lib/env";
import { simulatorInputSchema } from "@/lib/validation/schemas";
import { decryptToken } from "@/lib/encryption/token";
import { createDraft } from "@/server/conversations/drafts";
import { retryMessageAutomation } from "@/server/conversations/automation";
import { synchronizeGoogleAppointment } from "@/server/calendar/google";
import { providerCapability, replyWindowState } from "@/server/ai/guardrails/policies";
import { captureManualReplyLearning, createLearningCandidate, recordLearningSignal, signalKindForStage } from "@/server/ai/learning";
import { requireUser } from "@/server/auth/session";
import { ASSIGN_DENIED_MESSAGE, appendAssignmentHistory, assertConversationAccess, canAssignRecords } from "@/server/auth/access";
import { getChannelAdapter } from "@/server/channels";
import type { OutboundRequest, OutboundResult } from "@/server/channels";
import { audit, id, now, readStore, requireRecord, transact } from "@/server/db/repository";
import type { RejectionReasonCode, StoreData } from "@/server/db/types";
import { rejectionReasons } from "@/lib/rejection-reasons";
import { actionError, actionOk, type ActionResult } from "./result";

function refresh(): void {
  revalidatePath("/", "layout");
}

export async function simulateIncomingAction(input: { conversationId?: string; name?: string; text: string; type?: "private" | "comment" }): Promise<ActionResult> {
  try {
    // The simulator is a development/testing tool. In production (DEMO_MODE=false) it is
    // hidden from the UI and hard-disabled here so no simulated data can ever enter the
    // real workspace.
    if (!env.isDemo) throw new Error("المحاكي متاح فقط في بيئة التطوير التجريبية.");
    const user = await requireUser(["admin"]);
    const values = simulatorInputSchema.parse(input);
    const prepared = await transact((store) => {
      let conversation = values.conversationId ? store.conversations.find((item) => item.id === values.conversationId) : undefined;
      if (values.conversationId) requireRecord(conversation, "المحادثة");
      if (conversation) assertConversationAccess(user, conversation);
      if (!conversation) {
        const contact = { id: id("contact"), organizationId: store.organization.id, name: values.name || "عميل تجريبي", username: `simulator.${Date.now()}`, consentToContact: values.type !== "comment", avatarColor: "#79A99E", createdAt: now() };
        store.contacts.unshift(contact);
        // New conversations arrive unassigned — like webhook messages — so they land in the
        // admin queue until an admin assigns them to a sales agent.
        conversation = { id: id("conv"), organizationId: store.organization.id, contactId: contact.id, provider: "simulator", type: values.type, externalThreadId: id("sim-thread"), subject: values.type === "comment" ? "تعليق تجريبي" : undefined, status: "open", aiMode: "supervised", unread: 0, version: 0, lastMessageAt: now(), createdAt: now() };
        store.conversations.unshift(conversation);
      }
      const externalId = id("sim-event");
      if (store.messages.some((item) => item.externalId === externalId)) throw new Error("تمت معالجة هذا الحدث بالفعل.");
      store.drafts.filter((item) => item.conversationId === conversation!.id && item.status === "pending").forEach((item) => { item.status = "stale"; });
      const message = { id: id("msg"), organizationId: store.organization.id, conversationId: conversation.id, externalId, direction: "incoming" as const, kind: "text" as const, text: values.text, delivery: "received" as const, processing: conversation.aiMode === "supervised" ? { status: "pending" as const, updatedAt: now() } : undefined, createdAt: now() };
      store.messages.push(message);
      conversation.version += 1;
      conversation.unread += 1;
      conversation.lastMessageAt = message.createdAt;
      conversation.status = "open";
      let lead = store.leads.find((item) => item.conversationId === conversation!.id);
      if (!lead) {
        lead = { id: id("lead"), organizationId: store.organization.id, contactId: conversation.contactId, conversationId: conversation.id, currency: "EGP", preferredAreas: [], qualification: "new", assigneeId: conversation.assigneeId, source: conversation.provider, updatedAt: now() };
        store.leads.unshift(lead);
      }
      store.notifications.unshift({
        id: id("notice"),
        organizationId: store.organization.id,
        userId: conversation.assigneeId,
        title: "رسالة واردة جديدة",
        detail: `${store.contacts.find((item) => item.id === conversation!.contactId)?.name || "عميل تجريبي"} — المحاكي`,
        kind: "review",
        href: `/inbox?conversation=${conversation.id}`,
        read: false,
        createdAt: now(),
      });
      audit(store, { actorId: user.id, action: "conversation.message_received", entityType: "conversation", entityId: conversation.id, metadata: { provider: conversation.provider, type: conversation.type, simulated: true } });
      return { conversationId: conversation.id, sourceMessageId: message.id, aiMode: conversation.aiMode };
    });
    let draftId: string | undefined;
    if (prepared.aiMode === "supervised") draftId = await createDraft(prepared.conversationId, prepared.sourceMessageId, user.id);
    refresh();
    return actionOk(draftId ? "وصلت الرسالة وأصبحت المسودة جاهزة للمراجعة." : "وصلت الرسالة. الذكاء الاصطناعي متوقف في هذه المحادثة.", prepared.conversationId);
  } catch (error) { return actionError(error); }
}

export async function regenerateDraftAction(conversationId: string): Promise<ActionResult> {
  try {
    const user = await requireUser();
    const store = await readStore();
    const conversation = requireRecord(store.conversations.find((item) => item.id === conversationId), "المحادثة");
    assertConversationAccess(user, conversation);
    if (conversation.aiMode !== "supervised") throw new Error("استأنف وضع المراجعة الذكية قبل توليد مسودة.");
    const latest = store.messages.filter((item) => item.conversationId === conversationId && item.direction === "incoming" && item.kind === "text").sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    requireRecord(latest, "رسالة واردة");
    const draftId = await createDraft(conversationId, latest.id, user.id);
    refresh();
    return actionOk("تم توليد مسودة جديدة من أحدث سياق.", draftId);
  } catch (error) { return actionError(error); }
}

export async function retryMessageAnalysisAction(draftId: string): Promise<ActionResult> {
  try {
    const user = await requireUser();
    const store = await readStore();
    const draft = requireRecord(store.drafts.find((item) => item.id === draftId), "المسودة");
    const conversation = requireRecord(store.conversations.find((item) => item.id === draft.conversationId), "المحادثة");
    assertConversationAccess(user, conversation);
    if (draft.automation) return actionOk("تم تحليل الرسالة بالفعل.");
    const result = await retryMessageAutomation(draftId);
    refresh();
    if (result.outcome === "completed") return actionOk("تمت إعادة تحليل الرسالة وتنفيذ الإجراءات المستحقة.");
    if (result.reason === "stale_message") return actionOk("الرسالة قديمة؛ وصل سياق أحدث ولن يُعاد تحليلها.");
    if (result.outcome === "failed") return { ok: false, message: "فشل تحليل الرسالة. حاول مرة أخرى." };
    if (result.outcome === "skipped") return { ok: false, message: "نموذج الذكاء الاصطناعي غير مهيأ في هذه البيئة؛ لم يُشغَّل التحليل." };
    return actionOk("لم تُحدَّث نتيجة تحليل الرسالة.");
  } catch (error) { return actionError(error); }
}

export async function acceptStageSuggestionAction(draftId: string): Promise<ActionResult> {
  try {
    const user = await requireUser();
    await transact((store) => {
      const draft = requireRecord(store.drafts.find((item) => item.id === draftId), "المسودة");
      const conversation = requireRecord(store.conversations.find((item) => item.id === draft.conversationId), "المحادثة");
      assertConversationAccess(user, conversation);
      const automation = requireRecord(draft.automation, "نتيجة أتمتة الرسالة");
      if (automation.stageDecision !== "suggest" || !automation.stage) throw new Error("لا يوجد اقتراح مرحلة نشط لهذه المسودة.");
      const lead = requireRecord(store.leads.find((item) => item.conversationId === draft.conversationId), "العميل المحتمل");
      if (automation.previousStage && lead.qualification !== automation.previousStage) throw new Error("تغيرت مرحلة العميل بعد الاقتراح؛ راجع العميل قبل التطبيق.");
      const old = lead.qualification;
      lead.qualification = automation.stage;
      lead.updatedAt = now();
      automation.stageDecision = "applied";
      automation.stageChangedAt = now();
      automation.stageResolvedBy = user.id;
      recordLearningSignal(store, { kind: signalKindForStage(lead.qualification), leadId: lead.id, conversationId: lead.conversationId, sourceMessageId: draft.sourceMessageId, sourceDraftId: draft.id, value: lead.qualification, actorId: user.id });
      audit(store, { actorId: user.id, action: "ai.stage_changed", entityType: "lead", entityId: lead.id,
        metadata: { old, new: lead.qualification, sourceMessageId: draft.sourceMessageId, confidence: automation.confidence, acceptedBy: user.id } });
    });
    refresh();
    return actionOk("تم تطبيق المرحلة المقترحة.");
  } catch (error) { return actionError(error); }
}

export async function rejectStageSuggestionAction(draftId: string): Promise<ActionResult> {
  try {
    const user = await requireUser();
    await transact((store) => {
      const draft = requireRecord(store.drafts.find((item) => item.id === draftId), "المسودة");
      const conversation = requireRecord(store.conversations.find((item) => item.id === draft.conversationId), "المحادثة");
      assertConversationAccess(user, conversation);
      const automation = requireRecord(draft.automation, "نتيجة أتمتة الرسالة");
      if (automation.stageDecision !== "suggest") throw new Error("لا يوجد اقتراح مرحلة نشط لهذه المسودة.");
      automation.stageDecision = "rejected";
      automation.stageResolvedBy = user.id;
      const lead = store.leads.find((item) => item.conversationId === draft.conversationId);
      audit(store, { actorId: user.id, action: "ai.stage_suggestion_rejected", entityType: "lead", entityId: lead?.id || draft.conversationId,
        metadata: { sourceMessageId: draft.sourceMessageId, proposedStage: automation.stage } });
    });
    refresh();
    return actionOk("تم رفض اقتراح المرحلة.");
  } catch (error) { return actionError(error); }
}

export async function undoAutomaticStageAction(draftId: string): Promise<ActionResult> {
  try {
    const user = await requireUser();
    await transact((store) => {
      const draft = requireRecord(store.drafts.find((item) => item.id === draftId), "المسودة");
      const conversation = requireRecord(store.conversations.find((item) => item.id === draft.conversationId), "المحادثة");
      assertConversationAccess(user, conversation);
      const automation = requireRecord(draft.automation, "نتيجة أتمتة الرسالة");
      if (automation.stageDecision !== "applied" || !automation.stage || !automation.previousStage) throw new Error("لا يوجد تحديث تلقائي للمرحلة يمكن التراجع عنه.");
      const lead = requireRecord(store.leads.find((item) => item.conversationId === draft.conversationId), "العميل المحتمل");
      const changedAt = automation.stageChangedAt;
      const laterHumanEdit = Boolean(changedAt) && store.auditLogs.some((item) =>
        item.entityType === "lead" && item.entityId === lead.id && item.action === "lead.updated" && item.createdAt > changedAt!);
      if (lead.qualification !== automation.stage || laterHumanEdit) throw new Error("تغيرت مرحلة العميل بعد التحديث التلقائي؛ لم يُنفَّذ التراجع للحفاظ على التعديلات اللاحقة.");
      lead.qualification = automation.previousStage;
      lead.updatedAt = now();
      automation.stageDecision = "undone";
      automation.stageResolvedBy = user.id;
      recordLearningSignal(store, { kind: signalKindForStage(lead.qualification), leadId: lead.id, conversationId: lead.conversationId, sourceMessageId: draft.sourceMessageId, sourceDraftId: draft.id, value: lead.qualification, metadata: { undone: true }, actorId: user.id });
      audit(store, { actorId: user.id, action: "ai.stage_undone", entityType: "lead", entityId: lead.id,
        metadata: { from: automation.stage, to: automation.previousStage, sourceMessageId: draft.sourceMessageId } });
    });
    refresh();
    return actionOk("تم التراجع عن تحديث المرحلة التلقائي.");
  } catch (error) { return actionError(error); }
}

export async function undoAutomaticBookingAction(draftId: string): Promise<ActionResult> {
  let appointmentToSync: string | undefined;
  try {
    const user = await requireUser();
    await transact((store) => {
      const draft = requireRecord(store.drafts.find((item) => item.id === draftId), "المسودة");
      const conversation = requireRecord(store.conversations.find((item) => item.id === draft.conversationId), "المحادثة");
      assertConversationAccess(user, conversation);
      const automation = requireRecord(draft.automation, "نتيجة أتمتة الرسالة");
      const appointment = automation.appointment;
      if (appointment.status !== "booked" || !appointment.start) throw new Error("لا يوجد حجز تلقائي يمكن التراجع عنه.");
      if (appointment.kind === "office" && appointment.visitId) {
        const visit = requireRecord(store.officeVisits?.find((item) => item.id === appointment.visitId), "زيارة المكتب");
        const laterHumanEdit = store.auditLogs.some((item) => item.entityType === "office_visit" && item.entityId === visit.id
          && ["office_visit.saved", "office_visit.completed", "office_visit.cancelled"].includes(item.action));
        if (visit.status !== "confirmed" || visit.start !== appointment.start || visit.updatedAt !== visit.createdAt || laterHumanEdit) {
          throw new Error("تغير الحجز بعد إنشائه التلقائي؛ لم يُنفَّذ التراجع للحفاظ على التعديلات اللاحقة.");
        }
        visit.status = "cancelled";
        visit.updatedAt = now();
        automation.appointment = { ...appointment, status: "undone", undoneAt: now() };
        audit(store, { actorId: user.id, action: "ai.office_booking_undone", entityType: "office_visit", entityId: visit.id,
          metadata: { sourceMessageId: draft.sourceMessageId, start: appointment.start } });
      } else if (appointment.kind === "viewing" && appointment.appointmentId) {
        const record = requireRecord(store.appointments.find((item) => item.id === appointment.appointmentId), "المعاينة");
        const laterHumanEdit = store.auditLogs.some((item) => item.entityType === "appointment" && item.entityId === record.id
          && ["appointment.rescheduled", "appointment.confirmed", "appointment.completed", "appointment.cancelled"].includes(item.action));
        if (record.status !== "confirmed" || record.start !== appointment.start || laterHumanEdit) {
          throw new Error("تغير الحجز بعد إنشائه التلقائي؛ لم يُنفَّذ التراجع للحفاظ على التعديلات اللاحقة.");
        }
        record.status = "cancelled";
        record.syncStatus = "pending";
        record.updatedAt = now();
        automation.appointment = { ...appointment, status: "undone", undoneAt: now() };
        audit(store, { actorId: user.id, action: "ai.viewing_booking_undone", entityType: "appointment", entityId: record.id,
          metadata: { sourceMessageId: draft.sourceMessageId, start: appointment.start } });
        if (record.googleEventId) appointmentToSync = record.id;
      } else {
        throw new Error("لا يوجد حجز تلقائي يمكن التراجع عنه.");
      }
    });
    if (appointmentToSync) {
      try { await synchronizeGoogleAppointment(appointmentToSync); } catch { /* Local cancellation is kept even if Google cleanup fails. */ }
    }
    refresh();
    return actionOk("تم التراجع عن الحجز التلقائي وإلغاء الموعد.");
  } catch (error) { return actionError(error); }
}

function accessTokenFor(store: StoreData, request: OutboundRequest): string | undefined {
  if (request.provider === "messenger" || request.provider === "instagram" || request.provider === "whatsapp") {
    const channel = store.channels.find((item) => item.provider === request.provider);
    const encrypted = channel ? store.secrets.meta[channel.id]?.encryptedToken : undefined;
    return encrypted ? decryptToken(encrypted) : undefined;
  }
  // YouTube replies resolve their token from the connected Google account that owns the channel.
  return undefined;
}

export async function approveDraftAction(draftId: string, finalText: string): Promise<ActionResult> {
  let outboundId = "";
  let provider: OutboundRequest["provider"] = "simulator";
  try {
    const user = await requireUser();
    if (!finalText.trim() || finalText.length > 4000) throw new Error("نص الرد مطلوب وبحد أقصى ٤٠٠٠ حرف.");
    const prepared = await transact((store) => {
      const draft = requireRecord(store.drafts.find((item) => item.id === draftId), "المسودة");
      if (draft.status !== "pending") throw new Error("هذه المسودة لم تعد قابلة للاعتماد. راجع حالتها الحالية.");
      const conversation = requireRecord(store.conversations.find((item) => item.id === draft.conversationId), "المحادثة");
      assertConversationAccess(user, conversation);
      if (draft.conversationVersion !== conversation.version) {
        draft.status = "stale";
        throw new Error("وصلت رسالة أحدث؛ أصبحت المسودة قديمة ولا يمكن إرسالها.");
      }
      if (conversation.aiMode !== "supervised") throw new Error("الذكاء الاصطناعي متوقف. استخدم الرد اليدوي أو استأنف وضع المراجعة.");
      const window = replyWindowState(conversation);
      if (!window.allowed) throw new Error(window.reason);
      const capability = providerCapability(conversation.provider, conversation.type === "comment" ? "public_reply" : "private_reply");
      if (!capability.supported) throw new Error(capability.reason);
      draft.listingIds.forEach((listingId) => requireRecord(store.listings.find((item) => item.id === listingId && item.status === "available"), "وحدة مرتبطة بالمسودة أصبحت غير متاحة"));
      draft.status = "approved";
      draft.finalText = finalText.trim();
      draft.reviewerAction = finalText.trim() === draft.text ? "approved" : "edited";
      draft.reviewerId = user.id;
      draft.reviewedAt = now();
      const message = { id: id("outbound"), organizationId: store.organization.id, conversationId: conversation.id, direction: "outgoing" as const, kind: "text" as const, text: finalText.trim(), authorId: user.id, delivery: "pending" as const, createdAt: now() };
      store.messages.push(message);
      outboundId = message.id;
      provider = conversation.provider;
      store.feedback.unshift({ id: id("feedback"), organizationId: store.organization.id, draftId: draft.id, action: draft.reviewerAction, originalText: draft.text, finalText: finalText.trim(), context: { intent: draft.intent, provider: conversation.provider, listingIds: draft.listingIds }, createdAt: now() });
      if (draft.reviewerAction === "edited") {
        // Shared learning-candidate helper: redacts PII, dedupes, and stays `proposed` until an admin approves.
        createLearningCandidate(store, {
          kind: "lesson",
          title: `تصحيح مقترح: ${draft.intent}`,
          content: `المسودة الأصلية:\n${draft.text}\n\nالرد الذي اعتمده المراجع:\n${finalText.trim()}`,
          source: "draft_edit",
          actorId: user.id,
          conversationId: conversation.id,
          sourceMessageId: draft.sourceMessageId,
          sourceDraftId: draft.id,
        });
      }
      const lead = store.leads.find((item) => item.conversationId === conversation.id);
      if (lead) {
        Object.assign(lead, Object.fromEntries(Object.entries(draft.leadUpdates).filter(([, value]) => value !== undefined)));
        if (lead.qualification === "new" && Object.keys(draft.leadUpdates).length) lead.qualification = "qualifying";
        if (draft.leadUpdates.intent && draft.leadUpdates.budgetMax && draft.leadUpdates.bedrooms) lead.qualification = "qualified";
        lead.updatedAt = now();
      }
      conversation.unread = 0;
      audit(store, { actorId: user.id, action: `reply.${draft.reviewerAction}`, entityType: "reply_draft", entityId: draft.id, metadata: { conversationId: conversation.id, outboundId } });
      const encryptedStore = store;
      return { conversation, request: { provider: conversation.provider, threadId: conversation.externalThreadId, text: finalText.trim(), type: conversation.type, idempotencyKey: draft.id, accessToken: accessTokenFor(encryptedStore, { provider: conversation.provider } as OutboundRequest), recipientId: conversation.externalAccountId } satisfies OutboundRequest };
    });
    if (prepared.request.provider === "youtube") {
      const { getValidYouTubeAccessToken } = await import("@/server/calendar/google");
      try { prepared.request.accessToken = await getValidYouTubeAccessToken(prepared.request.recipientId, user.id); }
      catch { prepared.request.accessToken = undefined; }
    }
    const result = await getChannelAdapter(provider).send(prepared.request);
    await finalizeOutbound(outboundId, draftId, user.id, result);
    refresh();
    if (result.state === "sent") return actionOk(provider === "simulator" ? "تم اعتماد الرد وإرساله عبر المحاكي." : "تم اعتماد الرد وإرساله عبر القناة.");
    if (result.state === "uncertain") return { ok: false, message: "حالة التسليم غير مؤكدة. لم يتم إجراء إعادة إرسال تلقائية؛ تحقق من القناة أولًا." };
    return { ok: false, message: `تم حفظ الاعتماد لكن فشل الإرسال: ${result.error}` };
  } catch (error) { return actionError(error); }
}

async function finalizeOutbound(messageId: string, draftId: string | undefined, actorId: string, result: OutboundResult): Promise<void> {
  await transact((store) => {
    const message = requireRecord(store.messages.find((item) => item.id === messageId), "الرسالة الصادرة");
    const draft = draftId ? store.drafts.find((item) => item.id === draftId) : undefined;
    const conversation = requireRecord(store.conversations.find((item) => item.id === message.conversationId), "المحادثة");
    if (result.state === "sent") {
      message.delivery = "sent"; message.externalId = result.externalId; message.providerResponse = result.providerResponse;
      if (draft) draft.status = "sent";
      conversation.status = "open"; conversation.lastMessageAt = message.createdAt;
    } else if (result.state === "uncertain") {
      message.delivery = "uncertain"; message.providerResponse = result.providerResponse;
      if (draft) { draft.status = "failed"; draft.failureReason = "حالة التسليم غير مؤكدة؛ يلزم تحقق بشري قبل إعادة الإرسال."; }
    } else {
      message.delivery = "failed"; message.providerResponse = result.error;
      if (draft) { draft.status = "failed"; draft.failureReason = result.error; }
      store.notifications.unshift({ id: id("notice"), organizationId: store.organization.id, title: "فشل إرسال رد", detail: result.error, kind: "warning", href: "/review?status=failed", read: false, createdAt: now() });
    }
    audit(store, { actorId, action: `outbound.${result.state}`, entityType: "message", entityId: message.id, metadata: { conversationId: conversation.id, provider: conversation.provider } });
  });
}

export async function rejectDraftAction(draftId: string, feedback?: { reasonCode?: RejectionReasonCode; reasonNote?: string; correctedReply?: string }): Promise<ActionResult> {
  try {
    const user = await requireUser();
    if (feedback?.reasonCode && !rejectionReasons.includes(feedback.reasonCode)) throw new Error("سبب الرفض غير صالح.");
    const reasonNote = feedback?.reasonNote?.trim().slice(0, 500) || undefined;
    const correctedReply = feedback?.correctedReply?.trim().slice(0, 4000) || undefined;
    await transact((store) => {
      const draft = requireRecord(store.drafts.find((item) => item.id === draftId), "المسودة");
      if (draft.status !== "pending") throw new Error("يمكن رفض المسودات قيد المراجعة فقط.");
      draft.status = "rejected"; draft.reviewerAction = "rejected"; draft.reviewerId = user.id; draft.reviewedAt = now();
      const conversation = requireRecord(store.conversations.find((item) => item.id === draft.conversationId), "المحادثة");
      assertConversationAccess(user, conversation);
      conversation.status = "open";
      store.feedback.unshift({ id: id("feedback"), organizationId: store.organization.id, draftId, action: "rejected", originalText: draft.text, context: { intent: draft.intent, provider: conversation.provider, listingIds: draft.listingIds }, reasonCode: feedback?.reasonCode, reasonNote, createdAt: now() });
      // A corrected reply supplied by the reviewer becomes a proposed lesson; a bare rejection
      // (reason or no reason) never creates prompt-usable content.
      if (correctedReply) {
        createLearningCandidate(store, {
          kind: "lesson",
          title: `تصحيح بعد رفض: ${draft.intent}`,
          content: `المسودة المرفوضة:\n${draft.text}\n\nالرد الصحيح الذي كتبه المراجع:\n${correctedReply}${reasonNote ? `\n\nملاحظة المراجع:\n${reasonNote}` : ""}`,
          source: "rejection_correction",
          actorId: user.id,
          conversationId: conversation.id,
          sourceMessageId: draft.sourceMessageId,
          sourceDraftId: draft.id,
        });
      }
      audit(store, { actorId: user.id, action: "reply.rejected", entityType: "reply_draft", entityId: draft.id, metadata: { conversationId: conversation.id, reasonCode: feedback?.reasonCode, corrected: Boolean(correctedReply) } });
    });
    refresh(); return actionOk(correctedReply ? "تم رفض المسودة وحُفظ التصحيح كمقترح درس بانتظار الاعتماد." : "تم رفض المسودة. يمكنك كتابة رد يدوي أو توليد مسودة جديدة.");
  } catch (error) { return actionError(error); }
}

export async function setConversationModeAction(conversationId: string, mode: "supervised" | "human" | "paused"): Promise<ActionResult> {
  try {
    const user = await requireUser();
    await transact((store) => {
      const conversation = requireRecord(store.conversations.find((item) => item.id === conversationId), "المحادثة");
      assertConversationAccess(user, conversation);
      conversation.aiMode = mode;
      if (mode === "human") {
        // Assignment is admin-controlled; human mode does not assign or reassign records.
      }
      if (mode !== "supervised") store.drafts.filter((item) => item.conversationId === conversationId && item.status === "pending").forEach((item) => { item.status = "stale"; item.failureReason = "أوقفها تدخل بشري."; });
      if (mode === "human") conversation.status = "open";
      store.messages.push({ id: id("system"), organizationId: store.organization.id, conversationId, direction: "outgoing", kind: "system", text: mode === "human" ? `${user.name} تولى المحادثة وتوقف الذكاء الاصطناعي.` : mode === "paused" ? `${user.name} أوقف الذكاء الاصطناعي مؤقتًا.` : `${user.name} استأنف وضع المراجعة الذكية.`, authorId: user.id, delivery: "received", createdAt: now() });
      audit(store, { actorId: user.id, action: `conversation.ai_${mode}`, entityType: "conversation", entityId: conversationId, metadata: {} });
    });
    refresh(); return actionOk(mode === "human" ? "توليت المحادثة؛ لن يولّد الوكيل أي ردود." : mode === "paused" ? "توقف الوكيل في هذه المحادثة." : "تم استئناف المراجعة الذكية.");
  } catch (error) { return actionError(error); }
}

export async function sendManualReplyAction(conversationId: string, text: string): Promise<ActionResult> {
  let outboundId = "";
  try {
    const user = await requireUser();
    if (!text.trim() || text.length > 4000) throw new Error("اكتب ردًا صالحًا أولًا.");
    const request = await transact((store) => {
      const conversation = requireRecord(store.conversations.find((item) => item.id === conversationId), "المحادثة");
      assertConversationAccess(user, conversation);
      const window = replyWindowState(conversation);
      if (!window.allowed) throw new Error(window.reason);
      const capability = providerCapability(conversation.provider, conversation.type === "comment" ? "public_reply" : "private_reply");
      if (!capability.supported) throw new Error(capability.reason);
      const message = { id: id("outbound"), organizationId: store.organization.id, conversationId, direction: "outgoing" as const, kind: "text" as const, text: text.trim(), authorId: user.id, delivery: "pending" as const, createdAt: now() };
      store.messages.push(message); outboundId = message.id;
      return { provider: conversation.provider, threadId: conversation.externalThreadId, text: text.trim(), type: conversation.type, idempotencyKey: message.id, accessToken: accessTokenFor(store, { provider: conversation.provider } as OutboundRequest), recipientId: conversation.externalAccountId } satisfies OutboundRequest;
    });
    if (request.provider === "youtube") {
      const { getValidYouTubeAccessToken } = await import("@/server/calendar/google");
      try { request.accessToken = await getValidYouTubeAccessToken(request.recipientId, user.id); }
      catch { request.accessToken = undefined; }
    }
    const result = await getChannelAdapter(request.provider).send(request);
    await finalizeOutbound(outboundId, undefined, user.id, result);
    // Learning loop: a successfully sent manual reply becomes one proposed example candidate.
    // Failed/uncertain sends are never captured, and capture must never fail the send.
    if (result.state === "sent") {
      try { await captureManualReplyLearning(conversationId, outboundId, user.id); } catch { /* The reply is already sent; learning capture is best-effort. */ }
    }
    refresh();
    return result.state === "sent" ? actionOk("تم إرسال ردك اليدوي.") : { ok: false, message: result.state === "uncertain" ? "حالة التسليم غير مؤكدة؛ تحقق من القناة قبل أي محاولة أخرى." : `فشل الإرسال: ${result.error}` };
  } catch (error) { return actionError(error); }
}

export async function addInternalNoteAction(conversationId: string, text: string): Promise<ActionResult> {
  try {
    const user = await requireUser();
    if (!text.trim() || text.length > 2000) throw new Error("الملاحظة مطلوبة وبحد أقصى ٢٠٠٠ حرف.");
    await transact((store) => {
      const conversation = requireRecord(store.conversations.find((item) => item.id === conversationId), "المحادثة");
      assertConversationAccess(user, conversation);
      store.messages.push({ id: id("note"), organizationId: store.organization.id, conversationId, direction: "outgoing", kind: "note", text: text.trim(), authorId: user.id, delivery: "received", createdAt: now() });
      audit(store, { actorId: user.id, action: "conversation.note_added", entityType: "conversation", entityId: conversationId, metadata: {} });
    });
    refresh(); return actionOk("حُفظت الملاحظة داخليًا ولن تُرسل للعميل.");
  } catch (error) { return actionError(error); }
}

// Admin-only assignment action for conversations. Keeps the linked lead ownership in sync,
// records assignment metadata + history, and notifies the newly assigned Sales Agent.
// Passing null (or an empty string) unassigns the conversation and returns it to the admin queue.
export async function assignConversationAction(conversationId: string, assigneeId: string | null): Promise<ActionResult> {
  try {
    const actor = await requireUser();
    if (!canAssignRecords(actor)) throw new Error(ASSIGN_DENIED_MESSAGE);
    const targetId = assigneeId?.trim() || "";
    const message = await transact((store) => {
      const conversation = requireRecord(store.conversations.find((item) => item.id === conversationId), "المحادثة");
      const contact = store.contacts.find((item) => item.id === conversation.contactId);
      const lead = store.leads.find((item) => item.conversationId === conversationId);
      const timestamp = now();
      const previousAssigneeId = conversation.assigneeId;
      if (!targetId) {
        if (!previousAssigneeId && !lead?.assigneeId) return "المحادثة غير معيّنة بالفعل.";
        appendAssignmentHistory(conversation, undefined, actor.id, timestamp);
        if (lead) appendAssignmentHistory(lead, undefined, actor.id, timestamp);
        audit(store, { actorId: actor.id, action: "conversation.unassigned", entityType: "conversation", entityId: conversation.id, metadata: { previousAssigneeId } });
        return "أُلغي تعيين المحادثة وعادت إلى قائمة الإدارة المركزية.";
      }
      const assignee = requireRecord(store.users.find((item) => item.id === targetId && item.active && item.role === "agent"), "مسؤول المبيعات النشط");
      appendAssignmentHistory(conversation, assignee.id, actor.id, timestamp);
      if (lead) { appendAssignmentHistory(lead, assignee.id, actor.id, timestamp); lead.updatedAt = timestamp; }
      if (previousAssigneeId !== assignee.id && assignee.id !== actor.id) {
        store.notifications.unshift({
          id: id("notice"),
          organizationId: store.organization.id,
          userId: assignee.id,
          title: "تم تعيين محادثة جديدة لك",
          detail: `${contact?.name || "عميل"} — بواسطة ${actor.name}`,
          kind: "review",
          href: `/inbox?conversation=${conversation.id}`,
          read: false,
          createdAt: timestamp,
        });
      }
      audit(store, { actorId: actor.id, action: previousAssigneeId ? "conversation.reassigned" : "conversation.assigned", entityType: "conversation", entityId: conversation.id, metadata: { previousAssigneeId, newAssigneeId: assignee.id, assigneeName: assignee.name } });
      return previousAssigneeId ? `أُعيد تعيين المحادثة إلى ${assignee.name}.` : `تم تعيين المحادثة إلى ${assignee.name}.`;
    });
    refresh(); return actionOk(message);
  } catch (error) { return actionError(error); }
}

export async function markConversationReadAction(conversationId: string): Promise<ActionResult> {
  try {
    const user = await requireUser();
    await transact((store) => {
      const conversation = requireRecord(store.conversations.find((item) => item.id === conversationId), "المحادثة");
      assertConversationAccess(user, conversation);
      conversation.unread = 0;
      audit(store, { actorId: user.id, action: "conversation.read", entityType: "conversation", entityId: conversationId, metadata: {} });
    });
    refresh(); return actionOk("تمت القراءة.");
  } catch (error) { return actionError(error); }
}
