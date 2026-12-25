import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { NormalizedIncoming } from "@/server/channels";

const temporaryFile = path.join(process.cwd(), "data", `test-fallback-${process.pid}.json`);

beforeEach(() => { vi.resetModules(); process.env.LOCAL_DATA_FILE = temporaryFile; });
afterEach(() => { try { fs.rmSync(temporaryFile, { force: true }); } catch { /* best-effort cleanup */ } });

describe("draft fallback persistence", () => {
  it("marks drafts produced by the deterministic fallback and leaves legacy drafts untouched", async () => {
    const { resetDemoStore, readStore } = await import("@/server/db/repository"); await resetDemoStore();
    const { ingestNormalizedIncoming } = await import("@/server/conversations/ingest");
    const event: NormalizedIncoming = { provider: "simulator", eventId: "event-fb", externalAccountId: "sim", externalThreadId: "thread-fb", externalMessageId: "external-fb", senderId: "sender-fb", senderName: "عميل اختبار", type: "private", text: "عايز شقة للايجار", sentAt: new Date().toISOString() };
    const ingested = await ingestNormalizedIncoming(event);
    const store = await readStore();
    const draft = store.drafts.find((item) => item.sourceMessageId === ingested.messageId);
    // No Workers AI binding in tests: every newly generated draft comes from the fallback.
    expect(draft?.modelFallback).toBe(true);
    // Seeded legacy drafts predate the field and must not be rewritten.
    expect(store.drafts.filter((item) => item.modelFallback === true)).toHaveLength(1);
  });
});
