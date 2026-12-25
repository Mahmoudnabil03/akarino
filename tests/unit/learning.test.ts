import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const temporaryFile = path.join(process.cwd(), "data", `test-learning-${process.pid}.json`);

beforeEach(() => { vi.resetModules(); process.env.LOCAL_DATA_FILE = temporaryFile; });
afterEach(() => { try { fs.rmSync(temporaryFile, { force: true }); } catch { /* best-effort cleanup */ } });

describe("learning candidates", () => {
  it("creates one redacted proposed candidate and dedupes per source message", async () => {
    const { createSeedState } = await import("@/server/db/seed");
    const { createLearningCandidate } = await import("@/server/ai/learning");
    const store = createSeedState();
    const input = {
      kind: "example" as const,
      title: "مثال رد بشري — المحاكي",
      content: "رسالة العميل:\nاتصل بـ 01000000000 أو lead@example.com\n\nالرد البشري:\nتمام يا فندم",
      source: "manual_reply" as const,
      actorId: "user-ahmed",
      conversationId: "conv-mai",
      sourceMessageId: "msg-mai-3",
    };
    const created = createLearningCandidate(store, input);
    expect(created?.status).toBe("proposed");
    expect(created?.source).toBe("manual_reply");
    expect(created?.sourceConversationId).toBe("conv-mai");
    expect(created?.sourceMessageId).toBe("msg-mai-3");
    expect(created?.content).toContain("[رقم محذوف]");
    expect(created?.content).toContain("[بريد محذوف]");
    expect(created?.content).not.toContain("01000000000");
    // A retry or repeated finalization for the same source message must not duplicate.
    expect(createLearningCandidate(store, input)).toBeUndefined();
    expect(store.knowledge.filter((item) => item.source === "manual_reply")).toHaveLength(1);
  });

  it("dedupes outcome lessons by content hash when no source message exists", async () => {
    const { createSeedState } = await import("@/server/db/seed");
    const { createLearningCandidate } = await import("@/server/ai/learning");
    const store = createSeedState();
    const input = { kind: "lesson" as const, title: "درس من مكسب — إيجار", content: "ملخص محادثة المكسب", source: "outcome" as const, actorId: "user-ahmed" };
    expect(createLearningCandidate(store, input)?.status).toBe("proposed");
    expect(createLearningCandidate(store, input)).toBeUndefined();
    expect(store.knowledge.filter((item) => item.source === "outcome")).toHaveLength(1);
  });

  it("never creates empty candidates", async () => {
    const { createSeedState } = await import("@/server/db/seed");
    const { createLearningCandidate } = await import("@/server/ai/learning");
    const store = createSeedState();
    const before = store.knowledge.length;
    expect(createLearningCandidate(store, { kind: "lesson", title: "  ", content: "محتوى", source: "manual_reply", actorId: "u" })).toBeUndefined();
    expect(createLearningCandidate(store, { kind: "lesson", title: "عنوان", content: "   ", source: "manual_reply", actorId: "u" })).toBeUndefined();
    expect(store.knowledge).toHaveLength(before);
  });
});

describe("outcome signals", () => {
  it("records signals and skips exact duplicates", async () => {
    const { createSeedState } = await import("@/server/db/seed");
    const { recordLearningSignal, signalKindForStage } = await import("@/server/ai/learning");
    const store = createSeedState();
    expect(signalKindForStage("won")).toBe("stage_won");
    expect(signalKindForStage("lost")).toBe("stage_lost");
    expect(signalKindForStage("qualified")).toBe("stage_changed");
    const first = recordLearningSignal(store, { kind: "stage_won", leadId: "lead-mai", conversationId: "conv-mai", value: "won", actorId: "user-ahmed" });
    expect(first?.kind).toBe("stage_won");
    expect(recordLearningSignal(store, { kind: "stage_won", leadId: "lead-mai", conversationId: "conv-mai", value: "won", actorId: "user-ahmed" })).toBeUndefined();
    // A different stage value for the same lead is a new signal.
    expect(recordLearningSignal(store, { kind: "stage_changed", leadId: "lead-mai", conversationId: "conv-mai", value: "viewing", actorId: "user-ahmed" })?.kind).toBe("stage_changed");
    expect(store.learningSignals).toHaveLength(2);
  });
});

describe("manual reply capture", () => {
  it("captures a sent manual reply once and ignores pending deliveries", async () => {
    const { resetDemoStore, readStore, transact } = await import("@/server/db/repository");
    await resetDemoStore();
    const { captureManualReplyLearning } = await import("@/server/ai/learning");
    const outboundId = "outbound-manual-1";
    await transact((store) => {
      store.messages.push({ id: outboundId, organizationId: store.organization.id, conversationId: "conv-mai", direction: "outgoing", kind: "text", text: "الشقة متاحة يا فندم، تحب نحدد معاينة؟", authorId: "user-youssef", delivery: "sent", createdAt: new Date(Date.now() + 1000).toISOString() });
    });
    await captureManualReplyLearning("conv-mai", outboundId, "user-youssef");
    await captureManualReplyLearning("conv-mai", outboundId, "user-youssef");
    const store = await readStore();
    const manualFeedback = store.feedback.filter((item) => item.action === "manual" && item.outboundMessageId === outboundId);
    expect(manualFeedback).toHaveLength(1);
    expect(manualFeedback[0].sourceMessageId).toBe("msg-mai-3");
    const examples = store.knowledge.filter((item) => item.source === "manual_reply");
    expect(examples).toHaveLength(1);
    expect(examples[0].status).toBe("proposed");
    expect(examples[0].sourceMessageId).toBe("msg-mai-3");

    // Failed/pending deliveries never produce learning material.
    const pendingId = "outbound-manual-2";
    await transact((store) => {
      store.messages.push({ id: pendingId, organizationId: store.organization.id, conversationId: "conv-mai", direction: "outgoing", kind: "text", text: "محاولة أخرى", authorId: "user-youssef", delivery: "pending", createdAt: new Date(Date.now() + 2000).toISOString() });
    });
    await captureManualReplyLearning("conv-mai", pendingId, "user-youssef");
    const after = await readStore();
    expect(after.feedback.filter((item) => item.outboundMessageId === pendingId)).toHaveLength(0);
    expect(after.knowledge.filter((item) => item.source === "manual_reply")).toHaveLength(1);
  });
});
