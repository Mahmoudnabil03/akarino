import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import { env } from "@/lib/env";
import { verifyMetaSignature } from "@/server/channels/meta";
import { normalizeMetaPayload } from "@/server/channels/meta/normalize";
import { providerCapability, replyWindowState } from "@/server/ai/guardrails/policies";
import { createSeedState } from "@/server/db/seed";

afterEach(() => { env.metaAppSecret = ""; });

describe("channel verification and capabilities", () => {
  it("accepts a valid raw-body Meta signature and rejects modifications", () => {
    env.metaAppSecret = "test-secret"; const raw = JSON.stringify({ entry: [] }); const signature = `sha256=${createHmac("sha256", env.metaAppSecret).update(raw).digest("hex")}`;
    expect(verifyMetaSignature(raw, signature)).toBe(true); expect(verifyMetaSignature(`${raw} `, signature)).toBe(false); expect(verifyMetaSignature(raw, null)).toBe(false);
  });
  it("normalizes Messenger events and ignores echoes", () => {
    const events = normalizeMetaPayload({ object: "page", entry: [{ id: "page", messaging: [{ sender: { id: "sender" }, timestamp: 1700000000000, message: { mid: "m1", text: "hello" } }, { sender: { id: "page" }, message: { mid: "echo", text: "echo", is_echo: true } }] }] });
    expect(events).toHaveLength(1); expect(events[0]).toMatchObject({ provider: "messenger", externalMessageId: "m1", externalThreadId: "sender", type: "private" });
  });
  it("normalizes public Instagram comments", () => {
    const events = normalizeMetaPayload({ object: "instagram", entry: [{ id: "ig", changes: [{ field: "comments", value: { id: "c1", text: "price?", from: { id: "u1", username: "user" }, created_time: 1700000000 } }] }] });
    expect(events[0]).toMatchObject({ provider: "instagram", type: "comment", externalMessageId: "c1", text: "price?" });
  });
  it("explicitly rejects unsupported private YouTube and ungranted TikTok sending", () => {
    expect(providerCapability("youtube", "private_reply").supported).toBe(false); expect(providerCapability("tiktok", "public_reply").supported).toBe(false); expect(providerCapability("simulator", "private_reply").supported).toBe(true);
  });
  it("enforces external-provider reply windows but not simulator windows", () => {
    const state = createSeedState(); const conversation = state.conversations[0];
    conversation.provider = "messenger"; conversation.replyWindowEndsAt = new Date(Date.now() - 1000).toISOString(); expect(replyWindowState(conversation).allowed).toBe(false);
    conversation.provider = "simulator"; expect(replyWindowState(conversation).allowed).toBe(true);
  });
});
