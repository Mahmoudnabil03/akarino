import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";
import type { ChannelAdapter, OutboundRequest, OutboundResult } from "../types";

export function verifyMetaSignature(rawBody: string, signature: string | null): boolean {
  if (!env.metaAppSecret || !signature?.startsWith("sha256=")) return false;
  const expected = `sha256=${createHmac("sha256", env.metaAppSecret).update(rawBody).digest("hex")}`;
  const receivedBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  return receivedBuffer.length === expectedBuffer.length && timingSafeEqual(receivedBuffer, expectedBuffer);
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

export const messengerAdapter: ChannelAdapter = { provider: "messenger", send: sendMeta };
export const instagramAdapter: ChannelAdapter = { provider: "instagram", send: sendMeta };
