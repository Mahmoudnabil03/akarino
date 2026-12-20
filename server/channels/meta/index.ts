import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";
import type { ChannelAdapter, OutboundRequest, OutboundResult } from "../types";

export type MetaPlatform = "whatsapp" | "messenger" | "instagram";

// Determines the platform from the payload's `object` field rather than the request URL,
// so one endpoint can correctly serve WhatsApp, Messenger, and Instagram.
export function detectMetaPlatform(payload: unknown): MetaPlatform | null {
  if (!payload || typeof payload !== "object") return null;
  const object = (payload as { object?: string }).object;
  if (object === "whatsapp_business_account") return "whatsapp";
  if (object === "instagram") return "instagram";
  if (object === "page") return "messenger";
  return null;
}

// Payload protection uses the app secret. Instagram may live under a separate Meta app, so it
// uses INSTAGRAM_APP_SECRET when configured and otherwise reuses META_APP_SECRET. WhatsApp and
// Messenger always use META_APP_SECRET. The shared verify token is subscription config, not a secret.
export function metaAppSecretFor(platform: MetaPlatform | null): string {
  if (platform === "instagram" && env.instagramAppSecret) return env.instagramAppSecret;
  return env.metaAppSecret;
}

export function verifyMetaSignature(rawBody: string, signature: string | null, secret?: string): boolean {
  const key = secret ?? env.metaAppSecret;
  if (!key || !signature?.startsWith("sha256=")) return false;
  const expected = `sha256=${createHmac("sha256", key).update(rawBody).digest("hex")}`;
  const receivedBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  return receivedBuffer.length === expectedBuffer.length && timingSafeEqual(receivedBuffer, expectedBuffer);
}

function base64UrlDecodeToBuffer(value: string): Buffer {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  return Buffer.from(normalized + "=".repeat((4 - (normalized.length % 4)) % 4), "base64");
}

// Parses and verifies a Meta signed_request (used by the data-deletion and deauthorize callbacks).
// The format is <base64url(payload)>.<base64url(HMAC-SHA256(appSecret, payload))>, but some Meta
// flows send the signature first, and some tooling hex-encodes the signature; all variants are
// accepted as long as the HMAC verifies in constant time against the app secret.
export function parseMetaSignedRequest(signedRequest: string, secret?: string): { userId: string } | null {
  const key = secret ?? env.metaAppSecret;
  if (!key || typeof signedRequest !== "string") return null;
  const parts = signedRequest.trim().split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  const candidates: Array<[string, string]> = [[parts[0], parts[1]], [parts[1], parts[0]]];
  for (const [signaturePart, payloadPart] of candidates) {
    let payloadJson: string;
    try {
      payloadJson = base64UrlDecodeToBuffer(payloadPart).toString("utf8");
    } catch {
      continue;
    }
    let payload: { user_id?: string | number };
    try {
      payload = JSON.parse(payloadJson);
    } catch {
      continue;
    }
    const expectedRaw = createHmac("sha256", key).update(payloadPart).digest();
    const expectedHex = createHmac("sha256", key).update(payloadPart).digest("hex");
    const receivedCandidates = [base64UrlDecodeToBuffer(signaturePart), Buffer.from(signaturePart, "utf8")];
    for (const received of receivedCandidates) {
      const matchesRaw = received.length === expectedRaw.length && timingSafeEqual(received, expectedRaw);
      const matchesHex = received.length === expectedHex.length && timingSafeEqual(received, Buffer.from(expectedHex, "utf8"));
      if (matchesRaw || matchesHex) {
        const userId = payload.user_id !== undefined ? String(payload.user_id) : "";
        return userId ? { userId } : null;
      }
    }
  }
  return null;
}

async function sendMeta(request: OutboundRequest): Promise<OutboundResult> {
  if (!request.accessToken) return { state: "failed", error: "قناة Meta غير متصلة. أضف رمز وصول الصفحة من الإعدادات.", retryable: false };
  const isComment = request.type === "comment";
  const endpoint = isComment ? `${request.threadId}/comments` : "me/messages";
  const body = isComment
    ? { message: request.text }
    : { recipient: { id: request.threadId }, message: { text: request.text }, messaging_type: "RESPONSE" };
  try {
    const response = await fetch(`https://graph.facebook.com/${env.metaGraphVersion}/${endpoint}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${request.accessToken}` },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(12_000),
    });
    const payload = await response.json() as { id?: string; message_id?: string; error?: { message?: string; code?: number } };
    const externalId = payload.message_id || payload.id;
    if (!response.ok || !externalId) return { state: "failed", error: payload.error?.message || "رفض Meta طلب الإرسال.", retryable: response.status >= 500 };
    return { state: "sent", externalId, providerResponse: JSON.stringify({ id: externalId }) };
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") return { state: "uncertain", providerResponse: "انتهت مهلة الشبكة؛ تحقق من القناة قبل إعادة المحاولة." };
    return { state: "failed", error: "تعذر الوصول إلى Meta. لم يتم تأكيد الإرسال.", retryable: true };
  }
}

// WhatsApp Cloud API sends via POST /{phone_number_id}/messages. recipientId carries the
// business phone_number_id captured from the inbound webhook metadata.
async function sendWhatsApp(request: OutboundRequest): Promise<OutboundResult> {
  if (!request.accessToken) return { state: "failed", error: "قناة WhatsApp غير متصلة. أضف رمز وصول WhatsApp Cloud API من الإعدادات.", retryable: false };
  if (!request.recipientId) return { state: "failed", error: "معرف رقم WhatsApp (phone_number_id) غير متاح لهذه المحادثة.", retryable: false };
  try {
    const response = await fetch(`https://graph.facebook.com/${env.metaGraphVersion}/${request.recipientId}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${request.accessToken}` },
      body: JSON.stringify({ messaging_product: "whatsapp", to: request.threadId, type: "text", text: { body: request.text } }),
      signal: AbortSignal.timeout(12_000),
    });
    const payload = await response.json() as { messages?: Array<{ id?: string }>; error?: { message?: string; code?: number } };
    const externalId = payload.messages?.[0]?.id;
    if (!response.ok || !externalId) return { state: "failed", error: payload.error?.message || "رفض WhatsApp طلب الإرسال.", retryable: response.status >= 500 };
    return { state: "sent", externalId, providerResponse: JSON.stringify({ id: externalId }) };
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") return { state: "uncertain", providerResponse: "انتهت مهلة الشبكة؛ تحقق من القناة قبل إعادة المحاولة." };
    return { state: "failed", error: "تعذر الوصول إلى WhatsApp. لم يتم تأكيد الإرسال.", retryable: true };
  }
}

export const messengerAdapter: ChannelAdapter = { provider: "messenger", send: sendMeta };
export const instagramAdapter: ChannelAdapter = { provider: "instagram", send: sendMeta };
export const whatsappAdapter: ChannelAdapter = { provider: "whatsapp", send: sendWhatsApp };
