import type { ChannelAdapter, OutboundRequest, OutboundResult } from "../types";

async function sendYouTube(request: OutboundRequest): Promise<OutboundResult> {
  if (request.type === "private") return { state: "failed", error: "الرسائل الخاصة غير مدعومة رسميًا في YouTube.", retryable: false };
  if (!request.accessToken) return { state: "failed", error: "اربط حساب Google/YouTube قبل إرسال رد عام.", retryable: false };
  try {
    const response = await fetch("https://youtube.googleapis.com/youtube/v3/comments?part=snippet", {
      method: "POST", headers: { Authorization: `Bearer ${request.accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ snippet: { parentId: request.threadId, textOriginal: request.text } }), signal: AbortSignal.timeout(12_000),
    });
    const payload = await response.json() as { id?: string; error?: { message?: string } };
    if (!response.ok || !payload.id) return { state: "failed", error: payload.error?.message || "رفض YouTube الرد.", retryable: response.status >= 500 };
    return { state: "sent", externalId: payload.id, providerResponse: JSON.stringify({ id: payload.id }) };
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") return { state: "uncertain", providerResponse: "حالة رد YouTube غير مؤكدة؛ راجع التعليق قبل المحاولة مجددًا." };
    return { state: "failed", error: "تعذر الوصول إلى YouTube.", retryable: true };
  }
}

export const youtubeAdapter: ChannelAdapter = { provider: "youtube", send: sendYouTube };
