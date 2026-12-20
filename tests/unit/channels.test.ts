import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import { env } from "@/lib/env";
import { detectMetaPlatform, metaAppSecretFor, parseMetaSignedRequest, verifyMetaSignature } from "@/server/channels/meta";
import { normalizeMetaPayload } from "@/server/channels/meta/normalize";
import { providerCapability, replyWindowState } from "@/server/ai/guardrails/policies";
import { createSeedState } from "@/server/db/seed";

afterEach(() => { env.metaAppSecret = ""; env.instagramAppSecret = ""; });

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
  it("normalizes WhatsApp Cloud API messages into the common shape", () => {
    const events = normalizeMetaPayload({ object: "whatsapp_business_account", entry: [{ id: "waba", changes: [{ field: "messages", value: { messaging_product: "whatsapp", metadata: { display_phone_number: "201000000000", phone_number_id: "1053546579530900" }, contacts: [{ profile: { name: "عميل واتساب" }, wa_id: "201111111111" }], messages: [{ from: "201111111111", id: "wamid.X1", timestamp: "1700000000", type: "text", text: { body: "السعر كام؟" } }] } }] }] });
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ provider: "whatsapp", type: "private", externalMessageId: "wamid.X1", externalAccountId: "1053546579530900", externalThreadId: "201111111111", senderId: "201111111111", senderName: "عميل واتساب", text: "السعر كام؟" });
    expect(events[0].sentAt).toBe(new Date(1700000000 * 1000).toISOString());
  });
  it("ignores WhatsApp non-text messages and status echoes", () => {
    const events = normalizeMetaPayload({ object: "whatsapp_business_account", entry: [{ changes: [{ value: { metadata: { phone_number_id: "1" }, messages: [{ from: "2", id: "w1", type: "image", image: { id: "img" } }] } }] }] });
    expect(events).toHaveLength(0);
  });
  it("detects the platform from the payload object, not the URL", () => {
    expect(detectMetaPlatform({ object: "whatsapp_business_account" })).toBe("whatsapp");
    expect(detectMetaPlatform({ object: "page" })).toBe("messenger");
    expect(detectMetaPlatform({ object: "instagram" })).toBe("instagram");
    expect(detectMetaPlatform({ object: "unknown" })).toBeNull();
    expect(detectMetaPlatform(null)).toBeNull();
  });
  it("selects the per-platform app secret for signature verification", () => {
    env.metaAppSecret = "main-secret"; env.instagramAppSecret = "ig-secret";
    expect(metaAppSecretFor("whatsapp")).toBe("main-secret");
    expect(metaAppSecretFor("messenger")).toBe("main-secret");
    expect(metaAppSecretFor("instagram")).toBe("ig-secret");
    env.instagramAppSecret = "";
    expect(metaAppSecretFor("instagram")).toBe("main-secret");
    expect(metaAppSecretFor(null)).toBe("main-secret");
  });
  it("parses and verifies Meta signed_request payloads in both orderings and encodings", () => {
    env.metaAppSecret = "test-secret";
    const payload = Buffer.from(JSON.stringify({ user_id: "1234567", algorithm: "SHA256", issued_at: 1700000000 })).toString("base64url");
    const rawSig = createHmac("sha256", env.metaAppSecret).update(payload).digest("base64url");
    const hexSig = createHmac("sha256", env.metaAppSecret).update(payload).digest("hex");
    // Canonical Meta ordering (signature first) and the reversed ordering are both accepted.
    expect(parseMetaSignedRequest(`${rawSig}.${payload}`)).toEqual({ userId: "1234567" });
    expect(parseMetaSignedRequest(`${payload}.${rawSig}`)).toEqual({ userId: "1234567" });
    // Hex-encoded signatures are accepted too.
    expect(parseMetaSignedRequest(`${hexSig}.${payload}`)).toEqual({ userId: "1234567" });
    // Tampered signature or payload is rejected; unknown payloads are rejected.
    expect(parseMetaSignedRequest(`invalid.${payload}`)).toBeNull();
    const otherPayload = Buffer.from(JSON.stringify({ user_id: "999" })).toString("base64url");
    expect(parseMetaSignedRequest(`${rawSig}.${otherPayload}`)).toBeNull();
    expect(parseMetaSignedRequest("no-dot-here")).toBeNull();
  });
  it("verifies a WhatsApp payload against the main app secret and rejects the wrong secret", () => {
    env.metaAppSecret = "main-secret"; env.instagramAppSecret = "ig-secret";
    const raw = JSON.stringify({ object: "whatsapp_business_account", entry: [] });
    const mainSignature = `sha256=${createHmac("sha256", env.metaAppSecret).update(raw).digest("hex")}`;
    const igSignature = `sha256=${createHmac("sha256", env.instagramAppSecret).update(raw).digest("hex")}`;
    expect(verifyMetaSignature(raw, mainSignature, metaAppSecretFor("whatsapp"))).toBe(true);
    expect(verifyMetaSignature(raw, igSignature, metaAppSecretFor("whatsapp"))).toBe(false);
    expect(verifyMetaSignature(raw, igSignature, metaAppSecretFor("instagram"))).toBe(true);
  });
  it("explicitly rejects unsupported private YouTube and ungranted TikTok sending", () => {
    expect(providerCapability("youtube", "private_reply").supported).toBe(false); expect(providerCapability("tiktok", "public_reply").supported).toBe(false); expect(providerCapability("simulator", "private_reply").supported).toBe(true);
    expect(providerCapability("whatsapp", "private_reply").supported).toBe(true);
  });
  it("enforces external-provider reply windows but not simulator windows", () => {
    const state = createSeedState(); const conversation = state.conversations[0];
    conversation.provider = "messenger"; conversation.replyWindowEndsAt = new Date(Date.now() - 1000).toISOString(); expect(replyWindowState(conversation).allowed).toBe(false);
    conversation.provider = "simulator"; expect(replyWindowState(conversation).allowed).toBe(true);
  });
});
