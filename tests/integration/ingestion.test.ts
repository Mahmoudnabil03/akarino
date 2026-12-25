import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { NormalizedIncoming } from "@/server/channels";

const temporaryFile = path.join(process.cwd(), "data", `test-store-${process.pid}.json`);

beforeEach(() => { vi.resetModules(); process.env.LOCAL_DATA_FILE = temporaryFile; });
afterEach(() => { try { fs.rmSync(temporaryFile, { force: true }); } catch { /* best-effort cleanup */ } });

describe("normalized ingestion", () => {
  it("deduplicates an external event and creates one review path", async () => {
    const { resetDemoStore, readStore } = await import("@/server/db/repository"); await resetDemoStore();
    const { ingestNormalizedIncoming } = await import("@/server/conversations/ingest");
    const event: NormalizedIncoming = { provider: "simulator", eventId: "event-1", externalAccountId: "sim", externalThreadId: "thread-1", externalMessageId: "external-1", senderId: "sender-1", senderName: "عميل اختبار", type: "private", text: "عايز شقة للإيجار في التجمع ٣ غرف بميزانية ٣٥ ألف", sentAt: new Date().toISOString() };
    const first = await ingestNormalizedIncoming(event); const second = await ingestNormalizedIncoming(event);
    const store = await readStore(); expect(first.duplicate).toBe(false); expect(second.duplicate).toBe(true);
    expect(store.messages.filter((message) => message.externalId === "external-1")).toHaveLength(1); expect(store.drafts.filter((draft) => draft.conversationId === first.conversationId && draft.status === "pending")).toHaveLength(1);
  });
  it("marks an older pending draft stale when a newer message arrives", async () => {
    const { resetDemoStore, readStore } = await import("@/server/db/repository"); await resetDemoStore();
    const { ingestNormalizedIncoming } = await import("@/server/conversations/ingest");
    const base = { provider: "simulator", externalAccountId: "sim", externalThreadId: "thread-2", senderId: "sender-2", senderName: "عميل اختبار", type: "private", sentAt: new Date().toISOString() } as const;
    const first = await ingestNormalizedIncoming({ ...base, eventId: "event-2", externalMessageId: "external-2", text: "عايز شقة للايجار" });
    const storeAfterFirst = await readStore(); const oldDraft = storeAfterFirst.drafts.find((draft) => draft.conversationId === first.conversationId && draft.status === "pending")!;
    await ingestNormalizedIncoming({ ...base, eventId: "event-3", externalMessageId: "external-3", text: "في التجمع ٣ غرف بميزانية ٣٥ ألف" });
    const store = await readStore(); expect(store.drafts.find((draft) => draft.id === oldDraft.id)?.status).toBe("stale"); expect(store.drafts.filter((draft) => draft.conversationId === first.conversationId && draft.status === "pending")).toHaveLength(1);
  });
  it("creates the missing draft when a webhook delivery is retried after failure", async () => {
    const { resetDemoStore, readStore, transact } = await import("@/server/db/repository"); await resetDemoStore();
    const { ingestNormalizedIncoming } = await import("@/server/conversations/ingest");
    const event: NormalizedIncoming = { provider: "simulator", eventId: "event-retry", externalAccountId: "sim", externalThreadId: "thread-3", externalMessageId: "external-retry", senderId: "sender-3", senderName: "عميل اختبار", type: "private", text: "عايز شقة للإيجار", sentAt: new Date().toISOString() };
    const first = await ingestNormalizedIncoming(event);
    await transact((store) => {
      store.drafts = store.drafts.filter((draft) => draft.sourceMessageId !== first.messageId);
    });
    const retry = await ingestNormalizedIncoming(event);
    const store = await readStore();
    expect(first.duplicate).toBe(false); expect(retry.duplicate).toBe(true);
    expect(store.drafts.filter((draft) => draft.conversationId === first.conversationId && draft.status === "pending")).toHaveLength(1);
  });
});
