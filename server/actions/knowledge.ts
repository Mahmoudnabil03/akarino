"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/server/auth/session";
import { runEvaluationSuite } from "@/server/ai/evaluations/scenarios";
import { generateEgyptianReply } from "@/server/ai/agent/egyptian-agent";
import { readStore } from "@/server/db/repository";
import type { AgentOutput } from "@/lib/validation/schemas";
import { audit, id, now, requireRecord, transact } from "@/server/db/repository";
import type { KnowledgeStatus } from "@/server/db/types";
import { actionError, actionOk, type ActionResult } from "./result";

const launchSchema = z.object({
  developer: z.string().trim().min(1).max(120), compound: z.string().trim().min(1).max(120), name: z.string().trim().min(1).max(120),
  location: z.string().trim().max(120).optional(), unitType: z.string().trim().max(100).optional(),
  startingPrice: z.number().nonnegative().optional(), deliveryYear: z.number().int().min(2000).max(2100).optional(),
  sourceName: z.string().trim().max(200).optional(), sourceSnippet: z.string().trim().max(1000).optional(),
});
const knowledgeSchema = z.object({ kind: z.enum(["faq", "policy", "example", "lesson"]), title: z.string().trim().min(3).max(180), content: z.string().trim().min(10).max(10000), expiresAt: z.string().datetime().optional(), launch: launchSchema.optional() });
function refresh(): void { revalidatePath("/ai-studio"); }

export async function saveKnowledgeAction(input: unknown, knowledgeId?: string): Promise<ActionResult> {
  try {
    const user = await requireUser(["admin", "manager"]);
    const values = knowledgeSchema.parse(input);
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
        audit(store, { actorId: user.id, action: "knowledge.updated", entityType: "knowledge", entityId: entry.id, metadata: { status: entry.status } });
      } else {
          const approved = user.role === "admin" && !values.launch;
          const entry = { id: id("knowledge"), organizationId: store.organization.id, ...values, status: approved ? "approved" as const : "proposed" as const, createdBy: user.id, reviewedBy: approved ? user.id : undefined, approvedAt: approved ? now() : undefined, createdAt: now(), updatedAt: now() };
        store.knowledge.unshift(entry);
        audit(store, { actorId: user.id, action: "knowledge.created", entityType: "knowledge", entityId: entry.id, metadata: { status: entry.status } });
      }
    });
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
    refresh(); return actionOk("حُفظ دليل البيع. ستستخدمه المسودات الجديدة في الوضع التجريبي.");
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
      const run = { id: id("eval"), organizationId: store.organization.id, agentVersionId, status: score >= 90 ? "passed" as const : "failed" as const, score, results, createdAt: now() };
      store.evaluations.unshift(run); version.evaluationScore = score;
      audit(store, { actorId: user.id, action: "agent.evaluation_completed", entityType: "evaluation_run", entityId: run.id, metadata: { score, agentVersionId } });
      return run.id;
    });
    refresh(); return actionOk("اكتمل تقييم السيناريوهات ورُصدت النتائج بالتفصيل.", runId);
  } catch (error) { return actionError(error); }
}

export async function testAgentAction(input: { text: string; type: "private" | "comment" }): Promise<ActionResult & { output?: AgentOutput }> {
  try {
    await requireUser(["admin", "manager"]);
    if (!input.text.trim() || input.text.length > 4000) throw new Error("اكتب رسالة اختبار صالحة أولًا.");
    const store = await readStore();
    const output = await generateEgyptianReply({ text: input.text, type: input.type, listings: store.listings, organization: store.organization, knowledge: store.knowledge.filter((item) => item.status === "approved").map((item) => item.content) });
    return { ...actionOk("اكتمل الاختبار من دون حفظ محادثة أو إرسال رد."), output };
  } catch (error) { return actionError(error); }
}

export async function activateAgentVersionAction(agentVersionId: string): Promise<ActionResult> {
  try {
    const user = await requireUser(["admin"]);
    await transact((store) => {
      const version = requireRecord(store.agentVersions.find((item) => item.id === agentVersionId), "نسخة الوكيل");
      const latest = store.evaluations.filter((item) => item.agentVersionId === agentVersionId).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
      if (!latest || latest.status !== "passed" || latest.score < 90) throw new Error("التفعيل يتطلب تقييمًا ناجحًا بدرجة ٩٠٪ على الأقل.");
      store.agentVersions.forEach((item) => { if (item.status === "active") item.status = "archived"; });
      version.status = "active"; version.activatedAt = now();
      store.automation.globalEnabled = false; store.automation.rules.forEach((rule) => { rule.enabled = false; });
      audit(store, { actorId: user.id, action: "agent.activated", entityType: "agent_version", entityId: agentVersionId, metadata: { version: version.version, evaluationScore: latest.score } });
    });
    refresh(); return actionOk("فُعّلت النسخة وأُعيد ضبط الإرسال التلقائي إلى متوقف للمراجعة.");
  } catch (error) { return actionError(error); }
}
