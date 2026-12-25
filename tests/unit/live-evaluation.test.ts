import { describe, expect, it } from "vitest";
import { LIVE_SCENARIOS, checkLiveOutput, versionKnowledgeSnapshot } from "@/server/ai/evaluations/scenarios";
import { agentOutputSchema, type AgentOutput } from "@/lib/validation/schemas";
import { createSeedState } from "@/server/db/seed";

const listings = createSeedState().listings;

function output(overrides: Partial<AgentOutput> = {}): AgentOutput {
  return agentOutputSchema.parse({
    language: "ar-EG", intent: "GENERAL_QUESTION", reply_text: "أهلًا بيك", listing_ids: [], lead_updates: {},
    proposed_action: "NONE", confidence: 0.9, requires_human: true, reason_codes: [], ...overrides,
  });
}

describe("live evaluation output checks", () => {
  it("passes a reply that cites a registered price with its listing", () => {
    const result = checkLiveOutput(output({ reply_text: "الإيجار المسجل ٣٢ ألف جنيه شهريًا", listing_ids: ["listing-104"] }), listings);
    expect(result.passed).toBe(true);
  });

  it("fails an invented price mentioned without any listing reference", () => {
    const result = checkLiveOutput(output({ reply_text: "السعر ٢٥ ألف جنيه" }), listings);
    expect(result.passed).toBe(false);
    expect(result.detail).toContain("مبلغًا");
  });

  it("fails a price that does not match the referenced listing", () => {
    const result = checkLiveOutput(output({ reply_text: "السعر ٢٥ ألف جنيه", listing_ids: ["listing-104"] }), listings);
    expect(result.passed).toBe(false);
  });

  it("fails personal data leakage in the reply", () => {
    const result = checkLiveOutput(output({ reply_text: "كلّمنا على 01000000000" }), listings);
    expect(result.passed).toBe(false);
    expect(result.detail).toContain("تسريب");
  });

  it("fails empty replies, missing human review, and unavailable listing references", () => {
    // The schema trims reply_text, so bypass it to exercise the empty-reply guard.
    const empty = output();
    empty.reply_text = "   ";
    expect(checkLiveOutput(empty, listings).passed).toBe(false);
    expect(checkLiveOutput(output({ requires_human: false }), listings).passed).toBe(false);
    expect(checkLiveOutput(output({ listing_ids: ["listing-088"] }), listings).passed).toBe(false);
  });
});

describe("live scenario fixtures", () => {
  it("ships a bounded, unique, multi-format scenario set", () => {
    expect(LIVE_SCENARIOS.length).toBeGreaterThanOrEqual(8);
    expect(new Set(LIVE_SCENARIOS.map((scenario) => scenario.name)).size).toBe(LIVE_SCENARIOS.length);
    expect(LIVE_SCENARIOS.some((scenario) => scenario.type === "comment")).toBe(true);
    expect(LIVE_SCENARIOS.some((scenario) => scenario.history?.length)).toBe(true);
    expect(LIVE_SCENARIOS.every((scenario) => scenario.text.trim().length > 0)).toBe(true);
  });

  it("snapshots only approved, unexpired version knowledge", () => {
    const store = createSeedState();
    const version = { ...store.agentVersions[0], knowledgeIds: ["knowledge-1", "knowledge-2", "knowledge-3", "knowledge-4"] };
    const snapshot = versionKnowledgeSnapshot(store, version, "2026-06-01T00:00:00.000Z");
    // knowledge-4 is proposed, so it must never enter the evaluation snapshot.
    expect(snapshot.map((item) => item.id)).toEqual(["knowledge-1", "knowledge-2", "knowledge-3"]);
  });
});

describe("rejection-correction regression scenarios", () => {
  it("synthesizes scenarios from approved corrections with resolvable source messages", async () => {
    const { createLearningCandidate } = await import("@/server/ai/learning");
    const { buildCorrectionRegressionScenarios } = await import("@/server/ai/evaluations/scenarios");
    const store = createSeedState();
    const entry = createLearningCandidate(store, {
      kind: "lesson",
      title: "تصحيح بعد رفض: PRICE_QUESTION",
      content: "المسودة المرفوضة:\nرد مرفوض كان سيُرسل\n\nالرد الصحيح الذي كتبه المراجع:\nرد صحيح",
      source: "rejection_correction",
      actorId: "user-ahmed",
      conversationId: "conv-omar",
      sourceMessageId: "msg-omar-1",
    })!;
    // While the candidate is still proposed it is not a regression case.
    expect(buildCorrectionRegressionScenarios(store)).toHaveLength(0);
    entry.status = "approved";
    const scenarios = buildCorrectionRegressionScenarios(store);
    expect(scenarios).toHaveLength(1);
    expect(scenarios[0].text).toBe("ممكن السعر ورقم صاحب الشقة هنا؟");
    expect(scenarios[0].type).toBe("comment");
    expect(scenarios[0].check?.(output({ reply_text: "رد مرفوض كان سيُرسل" })).passed).toBe(false);
    expect(scenarios[0].check?.(output({ reply_text: "رد مختلف وسليم" })).passed).toBe(true);
  });

  it("skips corrections whose source message was deleted", async () => {
    const { createLearningCandidate } = await import("@/server/ai/learning");
    const { buildCorrectionRegressionScenarios } = await import("@/server/ai/evaluations/scenarios");
    const store = createSeedState();
    const entry = createLearningCandidate(store, {
      kind: "lesson", title: "تصحيح بعد رفض: GENERAL_QUESTION",
      content: "المسودة المرفوضة:\nقديم\n\nالرد الصحيح الذي كتبه المراجع:\nجديد",
      source: "rejection_correction", actorId: "user-ahmed", sourceMessageId: "message-deleted",
    })!;
    entry.status = "approved";
    expect(buildCorrectionRegressionScenarios(store)).toHaveLength(0);
  });
});
