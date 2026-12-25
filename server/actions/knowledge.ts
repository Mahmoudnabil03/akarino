"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { env } from "@/lib/env";
import { requireUser } from "@/server/auth/session";
import { runEvaluationSuite, runLiveEvaluation } from "@/server/ai/evaluations/scenarios";
import { generateEgyptianReply } from "@/server/ai/agent/egyptian-agent";
import { buildReplyContext } from "@/server/ai/context";
import { createLearningCandidate } from "@/server/ai/learning";
import { backfillKnowledgeEmbeddings, embedKnowledgeEntry, hasFreshEmbedding } from "@/server/ai/embeddings";
import { modelRuntimeAvailable } from "@/server/ai/workers-model";
import { readStore } from "@/server/db/repository";
import type { AgentOutput } from "@/lib/validation/schemas";
import { audit, id, now, requireRecord, transact } from "@/server/db/repository";
import type { KnowledgeStatus, Message } from "@/server/db/types";
import { actionError, actionOk, type ActionResult } from "./result";

const launchSchema = z.object({
  developer: z.string().trim().min(1).max(120), compound: z.string().trim().min(1).max(120), name: z.string().trim().min(1).max(120),
  location: z.string().trim().max(120).optional(), unitType: z.string().trim().max(100).optional(),
  startingPrice: z.number().nonnegative().optional(), deliveryYear: z.number().int().min(2000).max(2100).optional(),
  sourceName: z.string().trim().max(200).optional(), sourceSnippet: z.string().trim().max(1000).optional(),
});
const knowledgeSchema = z.object({ kind: z.enum(["faq", "policy", "example", "lesson"]), title: z.string().trim().min(3).max(180), content: z.string().trim().min(10).max(10000), expiresAt: z.string().datetime().optional(), launch: launchSchema.optional() });
function refresh(): void { revalidatePath("/ai-studio"); }

/**
 * Best-effort semantic embedding for a newly approved entry. Failures are logged and ignored:
 * retrieval falls back to keyword scoring, so approval never blocks on the AI binding.
 */
async function refreshKnowledgeEmbedding(knowledgeId: string): Promise<void> {
  try {
    const store = await readStore();
    const entry = store.knowledge.find((item) => item.id === knowledgeId);
    if (!entry || entry.status !== "approved" || hasFreshEmbedding(entry)) return;
    const computed = await embedKnowledgeEntry(entry);
    if (!computed) return;
    await transact((current) => {
      const target = current.knowledge.find((item) => item.id === knowledgeId);
      // Skip when content changed between snapshot and write; the hash guards staleness.
      if (!target || target.title !== entry.title || target.content !== entry.content) return;
      target.embedding = computed.embedding;
      target.embeddingModel = computed.embeddingModel;
      target.contentHash = computed.contentHash;
    });
  } catch (error) {
    console.warn("[knowledge] embedding refresh failed", error instanceof Error ? error.message : String(error));
  }
}

export async function saveKnowledgeAction(input: unknown, knowledgeId?: string): Promise<ActionResult> {
  try {
    const user = await requireUser(["admin", "manager"]);
    const values = knowledgeSchema.parse(input);
    let approvedEntryId: string | undefined;
    await transact((store) => {
      if (knowledgeId) {
        const entry = requireRecord(store.knowledge.find((item) => item.id === knowledgeId), "المعرفة");
        if (entry.status === "approved" && user.role !== "admin") throw new Error("تعديل معرفة معتمدة يحتاج مدير نظام.");
          if (entry.status === "approved" && (entry.launch || values.launch)) {
            const timestamp = now();
            store.knowledge.unshift({ ...entry, ...values, id: id("knowledge"), previousVersionId: entry.id, status: "proposed",
              createdBy: user.id, reviewedBy: undefined, approvedAt: undefined, createdAt: timestamp, updatedAt: timestamp });
            audit(store, { actorId: user.id, action: "knowledge.version_proposed", entityType: "knowledge", entityId: entry.id, metadata: {} });
            return;
          }
          if (entry.launch || values.launch) {
            Object.assign(entry, values, { status: "proposed", reviewedBy: undefined, approvedAt: undefined, updatedAt: now() });
            audit(store, { actorId: user.id, action: "knowledge.updated", entityType: "knowledge", entityId: entry.id, metadata: { status: "proposed" } });
            return;
          }
          Object.assign(entry, values, { status: user.role === "admin" ? "approved" : "proposed", reviewedBy: user.role === "admin" ? user.id : undefined, approvedAt: user.role === "admin" ? now() : undefined, updatedAt: now() });
        if (entry.status === "approved") approvedEntryId = entry.id;
        audit(store, { actorId: user.id, action: "knowledge.updated", entityType: "knowledge", entityId: entry.id, metadata: { status: entry.status } });
      } else {
          const approved = user.role === "admin" && !values.launch;
          const entry = { id: id("knowledge"), organizationId: store.organization.id, ...values, status: approved ? "approved" as const : "proposed" as const, createdBy: user.id, reviewedBy: approved ? user.id : undefined, approvedAt: approved ? now() : undefined, createdAt: now(), updatedAt: now() };
        store.knowledge.unshift(entry);
        if (approved) approvedEntryId = entry.id;
        audit(store, { actorId: user.id, action: "knowledge.created", entityType: "knowledge", entityId: entry.id, metadata: { status: entry.status } });
      }
    });
    if (approvedEntryId) await refreshKnowledgeEmbedding(approvedEntryId);
    refresh(); return actionOk(user.role === "admin" && !values.launch ? "حُفظت المعرفة واعتُمدت." : "حُفظت المعرفة كمقترح بانتظار المراجعة.");
  } catch (error) { return actionError(error); }
}

export async function setKnowledgeStatusAction(knowledgeId: string, status: KnowledgeStatus): Promise<ActionResult> {
  try {
    const user = await requireUser(["admin"]);
    if (!["draft", "proposed", "approved", "rejected", "archived"].includes(status)) throw new Error("حالة المعرفة غير صالحة.");
    await transact((store) => {
      const entry = requireRecord(store.knowledge.find((item) => item.id === knowledgeId), "المعرفة");
        entry.status = status; entry.reviewedBy = user.id; entry.updatedAt = now();
        if (status === "approved") entry.approvedAt = now();
        if (status === "approved" && entry.previousVersionId) {
          const previous = store.knowledge.find(item => item.id === entry.previousVersionId);
          if (previous && previous.status === "approved") { previous.status = "archived"; previous.updatedAt = now(); }
        }
      audit(store, { actorId: user.id, action: `knowledge.${status}`, entityType: "knowledge", entityId: knowledgeId, metadata: {} });
    });
    // Content edited after approval keeps its old embedding until re-approved; hashing detects staleness.
    if (status === "approved") await refreshKnowledgeEmbedding(knowledgeId);
    refresh(); return actionOk(status === "approved" ? "اعتُمد الدرس. أنشئ نسخة وكيل جديدة وشغّل التقييم قبل استخدامه." : "تم تحديث حالة المعرفة.");
  } catch (error) { return actionError(error); }
}

export async function updatePlaybookAction(playbook: string): Promise<ActionResult> {
  try {
    const user = await requireUser(["admin"]);
    if (playbook.trim().length < 30 || playbook.length > 12000) throw new Error("دليل البيع يجب أن يكون بين ٣٠ و١٢٠٠٠ حرف.");
    await transact((store) => {
      store.organization.playbook = playbook.trim();
      audit(store, { actorId: user.id, action: "agent.playbook_updated", entityType: "organization", entityId: store.organization.id, metadata: {} });
    });
    refresh(); return actionOk("حُفظ دليل البيع. المسودات الجديدة تتبع دليل النسخة النشطة، ويُستخدم دليل المنظمة عند عدم وجود نسخة نشطة.");
  } catch (error) { return actionError(error); }
}

export async function createAgentVersionAction(): Promise<ActionResult> {
  try {
    const user = await requireUser(["admin"]);
    const versionId = await transact((store) => {
      const active = store.agentVersions.find((item) => item.status === "active");
      const next = store.agentVersions.length + 1;
      const version = { id: id("agent"), organizationId: store.organization.id, version: `2.${next}`, status: "draft" as const, knowledgeIds: store.knowledge.filter((item) => item.status === "approved").map((item) => item.id), playbook: store.organization.playbook, createdAt: now() };
      store.agentVersions.unshift(version);
      if (active) audit(store, { actorId: user.id, action: "agent.version_created", entityType: "agent_version", entityId: version.id, metadata: { basedOn: active.version, knowledge: version.knowledgeIds.length } });
      return version.id;
    });
    refresh(); return actionOk("أُنشئت نسخة مسودة بالمعرفة المعتمدة. شغّل التقييم قبل التفعيل.", versionId);
  } catch (error) { return actionError(error); }
}

export async function runEvaluationAction(agentVersionId: string): Promise<ActionResult> {
  try {
    const user = await requireUser(["admin", "manager"]);
    const runId = await transact((store) => {
      const version = requireRecord(store.agentVersions.find((item) => item.id === agentVersionId), "نسخة الوكيل");
      const results = runEvaluationSuite(store.listings, { ...store.organization, playbook: version.playbook });
      const passedCount = results.filter((item) => item.passed).length;
      const score = Math.round((passedCount / results.length) * 100);
      const run = { id: id("eval"), organizationId: store.organization.id, agentVersionId, status: score >= 90 ? "passed" as const : "failed" as const, score, results, mode: "deterministic" as const, createdAt: now() };
      store.evaluations.unshift(run); version.evaluationScore = score;
      audit(store, { actorId: user.id, action: "agent.evaluation_completed", entityType: "evaluation_run", entityId: run.id, metadata: { score, agentVersionId, mode: "deterministic" } });
      return run.id;
    });
    refresh(); return actionOk("اكتمل تقييم السيناريوهات ورُصدت النتائج بالتفصيل.", runId);
  } catch (error) { return actionError(error); }
}

/**
 * Live-model evaluation for one agent version: runs every scenario against the real reply
 * model with the version's playbook and knowledge snapshot. Admin-only and bounded — it never
 * touches production drafts or conversations.
 */
export async function runLiveEvaluationAction(agentVersionId: string): Promise<ActionResult> {
  try {
    const user = await requireUser(["admin"]);
    if (!env.aiLiveEvaluation) throw new Error("التقييم الحي معطّل في إعدادات البيئة (AI_LIVE_EVALUATION).");
    if (!modelRuntimeAvailable()) throw new Error("التقييم الحي يتطلب ربط نموذج الذكاء الاصطناعي (Workers AI) في بيئة التشغيل.");
    const store = await readStore();
    const version = requireRecord(store.agentVersions.find((item) => item.id === agentVersionId), "نسخة الوكيل");
    const { results, score, durationMs, model } = await runLiveEvaluation({ store, version });
    const runId = await transact((current) => {
      const target = requireRecord(current.agentVersions.find((item) => item.id === agentVersionId), "نسخة الوكيل");
      const run = { id: id("eval"), organizationId: current.organization.id, agentVersionId, status: score >= 90 ? "passed" as const : "failed" as const, score, results, mode: "live" as const, model, durationMs, createdAt: now() };
      current.evaluations.unshift(run); target.evaluationScore = score;
      audit(current, { actorId: user.id, action: "agent.live_evaluation_completed", entityType: "evaluation_run", entityId: run.id, metadata: { score, agentVersionId, model, durationMs } });
      return run.id;
    });
    refresh();
    return actionOk(score >= 90
      ? `اكتمل التقييم الحي بدرجة ${score}٪ على النموذج ${model}.`
      : `اكتمل التقييم الحي بدرجة ${score}٪ — أقل من ٩٠٪ المطلوبة للتفعيل.`, runId);
  } catch (error) { return actionError(error); }
}

/**
 * Admin-triggered "suggest lessons from winning conversations": turns redacted won-lead
 * conversations into proposed lesson candidates. Never auto-approves anything.
 */
export async function suggestOutcomeLessonsAction(): Promise<ActionResult> {
  try {
    const user = await requireUser(["admin"]);
    const created = await transact((store) => {
      const signals = (store.learningSignals || []).filter((item) => item.kind === "stage_won");
      let count = 0;
      for (const signal of signals.slice(0, 20)) {
        const lead = store.leads.find((item) => item.id === signal.leadId);
        if (!lead?.conversationId) continue;
        const conversationMessages = store.messages
          .filter((item) => item.conversationId === lead.conversationId && item.kind === "text" && ["sent", "received"].includes(item.delivery))
          .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
          .slice(-14);
        if (conversationMessages.length < 4) continue;
        const digest = conversationMessages.map((item) => `${item.direction === "incoming" ? "العميل" : "الفريق"}: ${item.text}`).join("\n");
        const entry = createLearningCandidate(store, {
          kind: "lesson",
          title: `درس من مكسب — ${lead.intent === "sale" ? "بيع" : lead.intent === "rent" ? "إيجار" : "عميل"}`,
          content: `محادثة عميل انتهت بتحويل (won). استخلص أسلوبًا قابلًا لإعادة الاستخدام دون بيانات تواصل:\n${digest}`,
          source: "outcome",
          actorId: user.id,
          conversationId: lead.conversationId,
        });
        if (entry) count += 1;
      }
      return count;
    });
    refresh();
    return actionOk(created ? `اقتُرح ${created} درسًا من المكاسب بانتظار اعتمادك.` : "لا توجد محادثات مكسبة جديدة قابلة للاقتراح.");
  } catch (error) { return actionError(error); }
}

/**
 * On-demand embedding backfill for approved knowledge missing a fresh semantic vector.
 * The scheduled internal job runs this daily; the action lets an admin refresh immediately.
 */
export async function backfillKnowledgeEmbeddingsAction(): Promise<ActionResult> {
  try {
    await requireUser(["admin"]);
    const embedded = await backfillKnowledgeEmbeddings();
    refresh();
    return actionOk(embedded ? `حُدّثت تضمينات ${embedded} عنصرًا.` : "لا توجد عناصر تحتاج تحديث التضمينات.");
  } catch (error) { return actionError(error); }
}

export async function testAgentAction(input: { text: string; type: "private" | "comment" }): Promise<ActionResult & { output?: AgentOutput }> {
  try {
    await requireUser(["admin", "manager"]);
    if (!input.text.trim() || input.text.length > 4000) throw new Error("اكتب رسالة اختبار صالحة أولًا.");
    const store = await readStore();
    // Same context builder as production drafts: active-version playbook and version-scoped
    // knowledge, so test output matches what real drafts receive.
    const sourceMessage: Message = { id: "test-agent", organizationId: store.organization.id, conversationId: "test-agent", direction: "incoming", kind: "text", text: input.text.trim(), delivery: "received", createdAt: now() };
    const context = await buildReplyContext(store, { conversationId: "test-agent", sourceMessage });
    const output = await generateEgyptianReply({ text: input.text, type: input.type, listings: store.listings, organization: store.organization, knowledge: context.knowledge.map((item) => item.content), playbook: context.playbook });
    return { ...actionOk("اكتمل الاختبار من دون حفظ محادثة أو إرسال رد."), output };
  } catch (error) { return actionError(error); }
}

export async function activateAgentVersionAction(agentVersionId: string): Promise<ActionResult> {
  try {
    const user = await requireUser(["admin"]);
    await transact((store) => {
      const version = requireRecord(store.agentVersions.find((item) => item.id === agentVersionId), "نسخة الوكيل");
      const runs = store.evaluations.filter((item) => item.agentVersionId === agentVersionId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      const latest = runs[0];
      const latestLive = runs.find((item) => item.mode === "live");
      // With a live model available, activation requires a passing live evaluation (90%+).
      // Without one (flag off or no Workers AI binding), the deterministic gate still applies.
      const liveRequired = env.aiLiveEvaluation && modelRuntimeAvailable();
      if (liveRequired) {
        if (!latestLive || latestLive.status !== "passed" || latestLive.score < 90) throw new Error("التفعيل يتطلب تقييمًا ناجحًا للنموذج الحي بدرجة ٩٠٪ على الأقل. شغّل «تقييم النموذج الحي» أولًا.");
      } else if (!latest || latest.status !== "passed" || latest.score < 90) {
        throw new Error("التفعيل يتطلب تقييمًا ناجحًا بدرجة ٩٠٪ على الأقل.");
      }
      store.agentVersions.forEach((item) => { if (item.status === "active") item.status = "archived"; });
      version.status = "active"; version.activatedAt = now();
      store.automation.globalEnabled = false; store.automation.rules.forEach((rule) => { rule.enabled = false; });
      audit(store, { actorId: user.id, action: "agent.activated", entityType: "agent_version", entityId: agentVersionId, metadata: { version: version.version, evaluationScore: version.evaluationScore, mode: liveRequired ? "live" : "deterministic" } });
    });
    refresh(); return actionOk("فُعّلت النسخة وأُعيد ضبط الإرسال التلقائي إلى متوقف للمراجعة.");
  } catch (error) { return actionError(error); }
}
