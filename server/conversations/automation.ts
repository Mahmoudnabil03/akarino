import "server-only";
import { analyzeMessage, normalizeAnalysis } from "@/server/ai/message-analysis";
import { recordLearningSignal, signalKindForStage } from "@/server/ai/learning";
import { modelRuntimeAvailable } from "@/server/ai/workers-model";
import { decideStageProposal } from "@/lib/lead-stage-decisions";
import { officeAgentConflict } from "@/lib/office-reminders";
import { explicitCairoTime } from "@/lib/cairo-appointments";
import { relevantKnowledge } from "@/lib/knowledge-search";
import { audit, id, now, readStore, transact } from "@/server/db/repository";
import type { Message, MessageProcessingStatus, ReplyDraft, StoreData } from "@/server/db/types";
import { findAppointmentConflict } from "@/server/calendar/conflicts";
import { synchronizeGoogleAppointment } from "@/server/calendar/google";

export interface AutomationResult {
  syncAppointmentId?: string;
  outcome?: MessageProcessingStatus;
  reason?: string;
}

function explicitConfirmation(quote: string): boolean {
  return /تمام|موافق|أكد|اكد|ماشي|أوكي|اوكي|\b(?:yes|ok|okay|confirm(?:ed)?|tamam|mashy|aywa)\b/i.test(quote)
    && !/مش|الغي|إلغاء|لأ|لا |\b(?:no|not|cancel)\b/i.test(quote);
}

function explicitTimeQuote(quote: string, message: string): boolean {
  return Boolean(quote && message.includes(quote)
    && !/إلغاء|الغاء|الغي|غيّر|غير المعاد|تغيير|مش هاجي|مش جاي|مش هقدر|مش موافق|مش هحضر|\b(?:cancel|reschedule|cannot|can't)\b/i.test(message));
}

function setProcessing(source: Message | undefined, status: MessageProcessingStatus, reason?: string): Message["processing"] {
  if (!source) return undefined;
  source.processing = { status, ...(reason ? { reason } : {}), updatedAt: now() };
  return source.processing;
}

function isStale(store: StoreData, draft: ReplyDraft, source: Message): boolean {
  const conversation = store.conversations.find(item => item.id === draft.conversationId);
  if (!conversation || conversation.version !== draft.conversationVersion) return true;
  return store.messages.some(item => item.conversationId === draft.conversationId
    && item.direction === "incoming" && Date.parse(item.createdAt) > Date.parse(source.createdAt));
}

function failureOutcome(): { status: MessageProcessingStatus; reason: string } {
  return modelRuntimeAvailable()
    ? { status: "failed", reason: "analysis_failed" }
    : { status: "skipped", reason: "model_unavailable" };
}

/**
 * Apply the saved analysis for one draft once. The initial reply model call already produced
 * the analysis; this function never calls the model itself. Completed actions are reused for
 * regenerated drafts of the same source message so nothing is applied or booked twice.
 */
export async function processMessageAutomation(draftId: string): Promise<AutomationResult> {
  const snapshot = await readStore();
  const draft = snapshot.drafts.find(item => item.id === draftId);
  if (!draft || draft.automation) return {};
  const source = snapshot.messages.find(item => item.id === draft.sourceMessageId && item.direction === "incoming");
  const lead = snapshot.leads.find(item => item.conversationId === draft.conversationId);
  if (!source || !lead) return {};

  const previous = snapshot.drafts.find(item => item.id !== draft.id && item.sourceMessageId === source.id && item.automation)?.automation;
  if (previous) {
    return transact(store => {
      const current = store.drafts.find(item => item.id === draftId);
      const currentSource = store.messages.find(item => item.id === source.id);
      if (!current || current.automation) return { outcome: current?.automation ? "completed" : undefined };
      current.automation = structuredClone(previous);
      const processing = setProcessing(currentSource, "completed");
      return { outcome: processing?.status };
    });
  }

  if (isStale(snapshot, draft, source)) {
    return transact(store => {
      const current = store.drafts.find(item => item.id === draftId);
      const currentSource = store.messages.find(item => item.id === source.id);
      if (!current || current.automation) return {};
      if (!isStale(store, current, currentSource || source)) return {};
      const processing = setProcessing(currentSource, "skipped", "stale_message");
      return { outcome: processing?.status, reason: processing?.reason };
    });
  }

  const analysis = draft.analysis ? normalizeAnalysis(draft.analysis, source.text) : undefined;
  if (!analysis) {
    const failure = failureOutcome();
    return transact(store => {
      const current = store.drafts.find(item => item.id === draftId);
      const currentSource = store.messages.find(item => item.id === source.id);
      if (!current || current.automation || current.analysis) return {};
      const processing = setProcessing(currentSource, failure.status, failure.reason);
      return { outcome: processing?.status, reason: processing?.reason };
    });
  }

  let syncAppointmentId: string | undefined;
  let outcome: MessageProcessingStatus | undefined;
  let reason: string | undefined;

  await transact(store => {
    const current = store.drafts.find(item => item.id === draftId);
    const currentSource = store.messages.find(item => item.id === source.id);
    const conversation = store.conversations.find(item => item.id === draft.conversationId);
    const currentLead = store.leads.find(item => item.id === lead.id);
    if (!current || !currentSource || !currentLead || !conversation || current.automation) return;
    if (isStale(store, current, currentSource)) {
      const processing = setProcessing(currentSource, "skipped", "stale_message");
      outcome = processing?.status; reason = processing?.reason;
      return;
    }
    const already = store.drafts.find(item => item.id !== draftId && item.sourceMessageId === source.id && item.automation)?.automation;
    if (already) {
      current.automation = structuredClone(already);
      const processing = setProcessing(currentSource, "completed");
      outcome = processing?.status;
      return;
    }

    const manual = store.auditLogs.filter(item => item.entityType === "lead" && item.entityId === lead.id && item.action === "lead.updated")
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]?.createdAt;
    const lastChange = [manual, currentLead.qualification !== "new" ? currentLead.updatedAt : undefined].filter((value): value is string => Boolean(value)).sort().at(-1);
    const decision = decideStageProposal({ current: currentLead.qualification, proposed: analysis.suggested_stage,
      confidence: analysis.confidence, evidence: analysis.evidence, message: source.text, messageAt: source.createdAt, lastManualChangeAt: lastChange });
    const automation: NonNullable<ReplyDraft["automation"]> = {
      stage: analysis.suggested_stage || undefined,
      stageDecision: decision === "apply" ? "applied" : decision,
      previousStage: currentLead.qualification,
      evidence: analysis.evidence, confidence: analysis.confidence,
      knowledgeIds: current.knowledgeIds ?? [],
      appointment: { status: "none" },
    };
    if (decision === "apply" && analysis.suggested_stage) {
      const old = currentLead.qualification;
      currentLead.qualification = analysis.suggested_stage;
      currentLead.updatedAt = now();
      automation.stageChangedAt = currentLead.updatedAt;
      recordLearningSignal(store, { kind: signalKindForStage(currentLead.qualification), leadId: lead.id, conversationId: conversation.id, sourceMessageId: source.id, sourceDraftId: draft.id, value: currentLead.qualification, metadata: { automatic: true }, actorId: "system" });
      audit(store, { actorId: "system", action: "ai.stage_changed", entityType: "lead", entityId: lead.id,
        metadata: { old, new: currentLead.qualification, sourceMessageId: source.id, confidence: analysis.confidence } });
    }
    const appointment = analysis.appointment;
    if (appointment.requested) {
      const explicitStart = explicitCairoTime(appointment.time_quote, source.createdAt);
      const start = explicitStart || (appointment.start_iso && /(?:Z|[+-]\d{2}:\d{2})$/.test(appointment.start_iso) && Number.isFinite(Date.parse(appointment.start_iso))
        ? new Date(appointment.start_iso).toISOString() : undefined);
      automation.appointment = { status: currentLead.assigneeId ? "draft" : "unassigned", kind: appointment.kind || undefined, start };
      const confirmed = appointment.confirmed && appointment.confirmation_quote && source.text.includes(appointment.confirmation_quote)
        && explicitConfirmation(appointment.confirmation_quote) && explicitTimeQuote(appointment.time_quote, source.text) && Boolean(explicitStart);
      if (currentLead.assigneeId && appointment.kind === "office" && /المكتب|\boffice\b|\bmaktab\b/i.test(source.text) && confirmed && start && Date.parse(start) > Date.now()) {
        const end = new Date(Date.parse(start) + 30 * 60000).toISOString();
        const visits = store.officeVisits ||= [];
        const duplicate = visits.find(item => item.contactId === lead.contactId && item.start === start && item.status === "confirmed");
        if (duplicate) automation.appointment = { status: "booked", kind: "office", start, visitId: duplicate.id };
        else if (officeAgentConflict(currentLead.assigneeId, start, end, visits, store.appointments)) automation.appointment.status = "conflict";
        else {
          const visitId = id("office"); const timestamp = now();
          visits.push({ id: visitId, organizationId: store.organization.id, contactId: lead.contactId, conversationId: conversation.id,
            agentId: currentLead.assigneeId, location: "المكتب", start, durationMinutes: 30, status: "confirmed", createdAt: timestamp, updatedAt: timestamp });
          automation.appointment = { status: "booked", kind: "office", start, visitId };
          store.notifications.unshift({ id: id("notice"), organizationId: store.organization.id, userId: currentLead.assigneeId,
            title: "زيارة مكتب مؤكدة", detail: start, kind: "appointment", href: `/calendar?officeVisit=${visitId}`, read: false, createdAt: timestamp });
          audit(store, { actorId: "system", action: "ai.office_booked", entityType: "office_visit", entityId: visitId,
            metadata: { leadId: lead.id, sourceMessageId: source.id, start, confidence: analysis.confidence } });
        }
      } else if (currentLead.assigneeId && appointment.kind === "viewing" && confirmed && start && Date.parse(start) > Date.now()) {
        const message = source.text.toLowerCase();
        const matches = store.listings.filter(item => item.status === "available" && [item.title, item.externalId]
          .some(value => value && value.length >= 5 && message.includes(value.toLowerCase())));
        if (matches.length === 1) {
          const listingId = matches[0].id; const end = new Date(Date.parse(start) + 30 * 60000).toISOString();
          const duplicate = store.appointments.find(item => item.contactId === lead.contactId && item.listingId === listingId && item.start === start && item.status === "confirmed");
          if (duplicate) automation.appointment = { status: "booked", kind: "viewing", start, appointmentId: duplicate.id };
          else if (findAppointmentConflict(store.appointments, { agentId: currentLead.assigneeId, listingId, start, end, status: "confirmed" })
            || officeAgentConflict(currentLead.assigneeId, start, end, store.officeVisits || [], [])) automation.appointment.status = "conflict";
          else {
            const appointmentId = id("apt"); const timestamp = now();
            store.appointments.unshift({ id: appointmentId, organizationId: store.organization.id, contactId: lead.contactId, conversationId: conversation.id,
              listingId, agentId: currentLead.assigneeId, start, end, timezone: "Africa/Cairo", status: "confirmed",
              syncStatus: store.calendarConnections.some(item => item.userId === currentLead.assigneeId && item.status === "connected") ? "pending" : "not_connected", createdAt: timestamp, updatedAt: timestamp });
            automation.appointment = { status: "booked", kind: "viewing", start, appointmentId };
            syncAppointmentId = appointmentId;
            store.notifications.unshift({ id: id("notice"), organizationId: store.organization.id, userId: currentLead.assigneeId,
              title: "معاينة مؤكدة", detail: start, kind: "appointment", href: `/calendar?appointment=${appointmentId}`, read: false, createdAt: timestamp });
            audit(store, { actorId: "system", action: "ai.viewing_booked", entityType: "appointment", entityId: appointmentId,
              metadata: { leadId: lead.id, sourceMessageId: source.id, start, confidence: analysis.confidence } });
          }
        }
      } else if (!currentLead.assigneeId) {
        store.notifications.unshift({ id: id("notice"), organizationId: store.organization.id, title: "طلب موعد لعميل غير مسند",
          detail: "يرجى تعيين مسؤول ومراجعة الموعد.", kind: "appointment", href: `/review?draft=${draftId}`, read: false, createdAt: now() });
      }
    }
    current.automation = automation;
    const processing = setProcessing(currentSource, "completed");
    outcome = processing?.status;
    audit(store, { actorId: "system", action: "ai.message_analyzed", entityType: "lead", entityId: lead.id,
      metadata: { sourceMessageId: source.id, confidence: analysis.confidence, stageDecision: automation.stageDecision, appointment: automation.appointment.status } });
  });

  if (syncAppointmentId) {
    try { await synchronizeGoogleAppointment(syncAppointmentId); } catch { /* Booking stays saved; calendar UI shows the pending/failed sync status. */ }
  }
  return { syncAppointmentId, outcome, reason };
}

/**
 * Retry analysis for a draft whose initial combined reply call produced no analysis.
 * Uses the standalone analyzer once, saves the analysis on the draft, then applies it through
 * the same idempotent path so already-completed actions are never repeated.
 */
export async function retryMessageAutomation(draftId: string): Promise<AutomationResult> {
  const snapshot = await readStore();
  const draft = snapshot.drafts.find(item => item.id === draftId);
  if (!draft || draft.automation) return {};
  const source = snapshot.messages.find(item => item.id === draft.sourceMessageId && item.direction === "incoming");
  const lead = snapshot.leads.find(item => item.conversationId === draft.conversationId);
  if (!source || !lead) return {};

  if (snapshot.drafts.some(item => item.id !== draft.id && item.sourceMessageId === source.id && item.automation)) {
    return processMessageAutomation(draftId);
  }
  if (isStale(snapshot, draft, source)) {
    return transact(store => {
      const currentSource = store.messages.find(item => item.id === source.id);
      const processing = setProcessing(currentSource, "skipped", "stale_message");
      return { outcome: processing?.status, reason: processing?.reason };
    });
  }
  if (!draft.analysis) {
    const knowledge = relevantKnowledge(snapshot.knowledge, source.text, now());
    const analysis = await analyzeMessage({ message: source.text, timestamp: source.createdAt, knowledge: knowledge.map(item => item.content) });
    if (!analysis) {
      const failure = failureOutcome();
      return transact(store => {
        const currentSource = store.messages.find(item => item.id === source.id);
        const processing = setProcessing(currentSource, failure.status, failure.reason);
        return { outcome: processing?.status, reason: processing?.reason };
      });
    }
    const saved = await transact(store => {
      const current = store.drafts.find(item => item.id === draftId);
      const currentSource = store.messages.find(item => item.id === source.id);
      if (!current || current.automation) return false;
      current.analysis = normalizeAnalysis(analysis, source.text);
      setProcessing(currentSource, "pending");
      return true;
    });
    if (!saved) return {};
  }
  return processMessageAutomation(draftId);
}
