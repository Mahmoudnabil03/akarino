import { describe, expect, it } from "vitest";
import { buildHistory, buildReplyContext, resolveActiveAgentVersion } from "@/server/ai/context";
import { createSeedState } from "@/server/db/seed";
import type { Message } from "@/server/db/types";

function textMessage(partial: Pick<Message, "id" | "conversationId" | "direction" | "text" | "createdAt"> & Partial<Message>): Message {
  return { organizationId: "org-akarino", kind: "text", delivery: "received", ...partial } as Message;
}

describe("conversation history for grounded replies", () => {
  const source = textMessage({ id: "m5", conversationId: "c1", direction: "incoming", text: "طب لو دفعت كاش؟", createdAt: "2026-01-01T10:05:00.000Z" });
  const messages: Message[] = [
    textMessage({ id: "m1", conversationId: "c1", direction: "incoming", text: "شقة المعادي بكام؟", createdAt: "2026-01-01T10:00:00.000Z" }),
    textMessage({ id: "m2", conversationId: "c1", direction: "outgoing", kind: "note", text: "ملاحظة داخلية 01000000000", createdAt: "2026-01-01T10:01:00.000Z" }),
    textMessage({ id: "m3", conversationId: "c1", direction: "outgoing", kind: "system", text: "تولى المحادثة", createdAt: "2026-01-01T10:02:00.000Z" }),
    textMessage({ id: "m4", conversationId: "c1", direction: "outgoing", text: "السعر المسجل 22 ألف جنيه", createdAt: "2026-01-01T10:03:00.000Z" }),
    textMessage({ id: "m6", conversationId: "c2", direction: "incoming", text: "محادثة أخرى", createdAt: "2026-01-01T10:04:00.000Z" }),
    source,
  ];

  it("keeps only same-conversation text messages, excluding source, notes, system and other conversations", () => {
    const history = buildHistory(messages, "c1", source);
    expect(history).toEqual([
      { role: "customer", text: "شقة المعادي بكام؟", at: "2026-01-01T10:00:00.000Z" },
      { role: "sales", text: "السعر المسجل 22 ألف جنيه", at: "2026-01-01T10:03:00.000Z" },
    ]);
  });

  it("redacts phone numbers and emails before they reach the model", () => {
    const src = textMessage({ id: "x1", conversationId: "cx", direction: "incoming", text: "تمام", createdAt: "2026-01-01T10:00:10.000Z" });
    const msgs = [textMessage({ id: "x0", conversationId: "cx", direction: "incoming", text: "اتصل بـ 01000000000 أو a@b.com", createdAt: "2026-01-01T10:00:00.000Z" }), src];
    const history = buildHistory(msgs, "cx", src);
    expect(history[0].text).toContain("[phone]");
    expect(history[0].text).toContain("[email]");
    expect(history[0].text).not.toContain("01000000000");
    expect(history[0].text).not.toContain("a@b.com");
  });

  it("stays bounded by message count and character budget from the recent end", () => {
    const src = textMessage({ id: "t99", conversationId: "ct", direction: "incoming", text: "؟", createdAt: "2026-01-01T11:00:00.000Z" });
    const msgs = Array.from({ length: 20 }, (_, index) => textMessage({ id: `t${index}`, conversationId: "ct", direction: "incoming", text: "ك".repeat(500), createdAt: new Date(Date.parse("2026-01-01T10:00:00.000Z") + index * 1000).toISOString() }));
    const history = buildHistory([...msgs, src], "ct", src, { limit: 12, charLimit: 1200 });
    expect(history.length).toBeLessThanOrEqual(12);
    expect(history.reduce((sum, item) => sum + item.text.length, 0)).toBeLessThanOrEqual(1200);
    expect(history[history.length - 1].at).toBe("2026-01-01T10:00:19.000Z");
  });

  it("never includes messages newer than the source message", () => {
    const later = textMessage({ id: "m7", conversationId: "c1", direction: "incoming", text: "رسالة أحدث", createdAt: "2026-01-01T10:06:00.000Z" });
    const history = buildHistory([...messages, later], "c1", source);
    expect(history.some((item) => item.text === "رسالة أحدث")).toBe(false);
  });
});

describe("reply context builder", () => {
  const source = textMessage({ id: "d1", conversationId: "conv-mai", direction: "incoming", text: "عايز رقم صاحب الشقة", createdAt: "2026-01-01T10:00:00.000Z" });

  it("uses the active version playbook and only its knowledge IDs", async () => {
    const store = createSeedState();
    const version = resolveActiveAgentVersion(store);
    expect(version?.id).toBe("agent-v1");
    const context = await buildReplyContext(store, { conversationId: "conv-mai", sourceMessage: source });
    expect(context.playbook).toBe(version?.playbook);
    expect(context.playbookSource).toBe("agent_version");
    expect(context.versionId).toBe("agent-v1");
    expect(context.knowledge.length).toBeGreaterThan(0);
    expect(context.knowledge.every((item) => version!.knowledgeIds.includes(item.id))).toBe(true);
  });

  it("falls back to the organization playbook and keyword retrieval without an active version", async () => {
    const store = createSeedState();
    store.agentVersions.forEach((item) => { item.status = "archived"; });
    const privacySource = textMessage({ id: "d2", conversationId: "conv-mai", direction: "incoming", text: "الخصوصية في التعليقات", createdAt: "2026-01-01T10:00:00.000Z" });
    const context = await buildReplyContext(store, { conversationId: "conv-mai", sourceMessage: privacySource });
    expect(context.playbookSource).toBe("organization");
    expect(context.playbook).toBe(store.organization.playbook);
    expect(context.knowledge.map((item) => item.id)).toContain("knowledge-1");
  });

  it("caps the playbook at the shared prompt budget", async () => {
    const store = createSeedState();
    resolveActiveAgentVersion(store)!.playbook = "ط".repeat(5000);
    const context = await buildReplyContext(store, { conversationId: "conv-mai", sourceMessage: source });
    expect(context.playbook?.length).toBe(4000);
  });
});
