import "server-only";
import { generateEgyptianReplyWithMeta } from "@/server/ai/agent/egyptian-agent";
import { buildReplyContext } from "@/server/ai/context";
import { audit, id, now, readStore, requireRecord, transact } from "@/server/db/repository";
import { assertConversationAccess } from "@/server/auth/access";
import type { ReplyDraft } from "@/server/db/types";
import { processMessageAutomation } from "./automation";

export async function createDraft(conversationId: string, sourceMessageId: string, actorId: string): Promise<string> {
  const snapshot = await readStore();
  const conversation = requireRecord(snapshot.conversations.find((item) => item.id === conversationId), "المحادثة");
  if (actorId !== "system") {
    const actor = requireRecord(snapshot.users.find((item) => item.id === actorId), "المستخدم");
    assertConversationAccess(actor, conversation);
  }
  const source = requireRecord(snapshot.messages.find((item) => item.id === sourceMessageId), "الرسالة");
  const lead = snapshot.leads.find((item) => item.conversationId === conversationId);
  const recentListingIds = snapshot.drafts.filter((item) => item.conversationId === conversationId).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 2).flatMap((item) => item.listingIds);
  // Grounded context: active-version playbook, version-scoped knowledge, bounded redacted history.
  const context = await buildReplyContext(snapshot, { conversationId, sourceMessage: source, lead });
  const { output, fallback } = await generateEgyptianReplyWithMeta({ text: source.text, type: conversation.type, listings: snapshot.listings, lead, organization: snapshot.organization, recentListingIds, knowledge: context.knowledge.map(item => item.content), timestamp: source.createdAt, playbook: context.playbook, history: context.history });
  const draftId = await transact((store) => {
    const current = requireRecord(store.conversations.find((item) => item.id === conversationId), "المحادثة");
    if (actorId !== "system") {
      const currentActor = requireRecord(store.users.find((item) => item.id === actorId), "المستخدم");
      assertConversationAccess(currentActor, current);
    }
    if (current.version !== conversation.version || current.aiMode !== "supervised") throw new Error("تغيرت المحادثة أثناء تجهيز المسودة. جهّز مسودة جديدة من أحدث رسالة.");
    store.drafts.filter((item) => item.conversationId === conversationId && item.status === "pending").forEach((item) => { item.status = "stale"; });
    const draft: ReplyDraft = { id: id("draft"), organizationId: store.organization.id, conversationId, sourceMessageId, conversationVersion: current.version, language: output.language, intent: output.intent, text: output.reply_text, listingIds: output.listing_ids, knowledgeIds: output.knowledge_refs?.map(index => context.knowledge[index - 1]?.id).filter(Boolean), leadUpdates: output.lead_updates, proposedAction: output.proposed_action, confidence: output.confidence, requiresHuman: true, reasonCodes: output.reason_codes, status: "pending", modelFallback: fallback, analysis: output.analysis, createdAt: now() };
    store.drafts.unshift(draft); current.status = "waiting_review";
    store.notifications.unshift({ id: id("notice"), organizationId: store.organization.id, userId: current.assigneeId, title: "مسودة جديدة بانتظار المراجعة", detail: `${current.type === "comment" ? "تعليق عام" : "رسالة خاصة"} — ثقة ${Math.round(output.confidence * 100)}٪`, kind: "review", href: `/review?draft=${draft.id}`, read: false, createdAt: now() });
    audit(store, { actorId, action: "ai.draft_created", entityType: "reply_draft", entityId: draft.id, metadata: { conversationId, intent: output.intent, confidence: output.confidence } });
    return draft.id;
  });
  try { await processMessageAutomation(draftId); } catch { /* Keep the saved draft for human review. */ }
  return draftId;
}
