import "server-only";
import { redactPersonalData } from "@/lib/security/redact";
import { providerLabels } from "@/lib/utils";
import { audit, id, now, transact } from "@/server/db/repository";
import type { KnowledgeEntry, LearningSignal, LearningSignalKind, Lead, StoreData } from "@/server/db/types";
import { contentHash } from "./embeddings";

export interface LearningCandidateInput {
  kind: "example" | "lesson";
  title: string;
  /** Raw content; PII is redacted here before anything is stored. */
  content: string;
  source: "draft_edit" | "manual_reply" | "rejection_correction" | "outcome";
  actorId: string;
  conversationId?: string;
  sourceMessageId?: string;
  sourceDraftId?: string;
}

/**
 * Create one reviewable learning candidate. Always saved as `proposed` — nothing created
 * here can enter a prompt until an admin approves it in AI Studio. Content is redacted and
 * deduplicated: one candidate per source message (or per identical outcome digest).
 */
export function createLearningCandidate(store: StoreData, input: LearningCandidateInput): KnowledgeEntry | undefined {
  const title = input.title.trim().slice(0, 180);
  const content = redactPersonalData(input.content.trim()).slice(0, 10000);
  if (!title || !content) return undefined;
  const hash = contentHash(`${title}\n${content}`);
  const duplicate = store.knowledge.some((entry) => input.sourceMessageId
    ? entry.source === input.source && entry.sourceMessageId === input.sourceMessageId && (entry.sourceConversationId || undefined) === (input.conversationId || undefined)
    : entry.source === input.source && entry.contentHash === hash);
  if (duplicate) return undefined;
  const entry: KnowledgeEntry = {
    id: id("knowledge"),
    organizationId: store.organization.id,
    kind: input.kind,
    title,
    content,
    status: "proposed",
    source: input.source,
    sourceConversationId: input.conversationId,
    sourceMessageId: input.sourceMessageId,
    sourceDraftId: input.sourceDraftId,
    contentHash: hash,
    createdBy: input.actorId,
    createdAt: now(),
    updatedAt: now(),
  };
  store.knowledge.unshift(entry);
  audit(store, { actorId: input.actorId, action: "learning.candidate_created", entityType: "knowledge", entityId: entry.id, metadata: { source: input.source, kind: input.kind } });
  return entry;
}

/** Map a lead stage to its outcome signal kind. */
export function signalKindForStage(stage: Lead["qualification"]): LearningSignalKind {
  if (stage === "won") return "stage_won";
  if (stage === "lost") return "stage_lost";
  return "stage_changed";
}

/**
 * Record an outcome-based learning signal. Signals are never prompt-usable by themselves;
 * they can seed proposed lessons after admin review. Duplicates of the same kind/value for
 * the same lead and conversation are skipped.
 */
export function recordLearningSignal(
  store: StoreData,
  input: { kind: LearningSignalKind; leadId: string; conversationId?: string; sourceMessageId?: string; sourceDraftId?: string; value?: string; metadata?: Record<string, unknown>; actorId: string },
): LearningSignal | undefined {
  const signals = (store.learningSignals ||= []);
  const duplicate = signals.some((item) => item.kind === input.kind && item.leadId === input.leadId
    && (item.value || undefined) === (input.value || undefined)
    && (item.conversationId || undefined) === (input.conversationId || undefined));
  if (duplicate) return undefined;
  const signal: LearningSignal = {
    id: id("signal"),
    organizationId: store.organization.id,
    kind: input.kind,
    leadId: input.leadId,
    conversationId: input.conversationId,
    sourceMessageId: input.sourceMessageId,
    sourceDraftId: input.sourceDraftId,
    value: input.value,
    metadata: input.metadata,
    createdAt: now(),
    createdBy: input.actorId,
  };
  signals.unshift(signal);
  return signal;
}

/**
 * Capture a successfully sent manual sales reply as learning material: one `manual` feedback
 * event plus one proposed `example` candidate. Idempotent per outbound message; failed and
 * uncertain deliveries are never captured. Must never throw into the caller's send flow.
 */
export async function captureManualReplyLearning(conversationId: string, outboundMessageId: string, actorId: string): Promise<void> {
  await transact((store) => {
    const conversation = store.conversations.find((item) => item.id === conversationId);
    const outbound = store.messages.find((item) => item.id === outboundMessageId);
    if (!conversation || !outbound || outbound.direction !== "outgoing" || outbound.delivery !== "sent") return;
    if (store.feedback.some((item) => item.action === "manual" && item.outboundMessageId === outboundMessageId)) return;
    const source = store.messages
      .filter((item) => item.conversationId === conversationId && item.direction === "incoming" && item.kind === "text" && Date.parse(item.createdAt) < Date.parse(outbound.createdAt))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    const intent = store.leads.find((item) => item.conversationId === conversationId)?.intent;
    store.feedback.unshift({
      id: id("feedback"),
      organizationId: store.organization.id,
      draftId: "",
      action: "manual",
      originalText: source?.text ?? "",
      finalText: outbound.text,
      context: { intent: intent || "MANUAL_REPLY", provider: conversation.provider, listingIds: [] },
      conversationId,
      sourceMessageId: source?.id,
      outboundMessageId,
      createdAt: now(),
    });
    createLearningCandidate(store, {
      kind: "example",
      title: `مثال رد بشري — ${providerLabels[conversation.provider]}`,
      content: `رسالة العميل:\n${source?.text ?? ""}\n\nالرد البشري الذي أُرسل:\n${outbound.text}`,
      source: "manual_reply",
      actorId,
      conversationId,
      sourceMessageId: source?.id,
    });
  });
}
