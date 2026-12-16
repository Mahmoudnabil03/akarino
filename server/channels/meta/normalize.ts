import type { NormalizedIncoming } from "../types";

export function normalizeMetaPayload(payload: unknown): NormalizedIncoming[] {
  if (!payload || typeof payload !== "object") return [];
  const body = payload as { object?: string; entry?: Array<{ id?: string; time?: number; messaging?: Array<{ sender?: { id?: string }; recipient?: { id?: string }; timestamp?: number; message?: { mid?: string; text?: string; is_echo?: boolean } }>; changes?: Array<{ field?: string; value?: { id?: string; comment_id?: string; text?: string; message?: string; created_time?: number; from?: { id?: string; username?: string; name?: string }; parent_id?: string } }> }> };
  const provider = body.object === "instagram" ? "instagram" : "messenger";
  const events: NormalizedIncoming[] = [];
  body.entry?.forEach((entry) => {
    entry.messaging?.forEach((messaging) => {
      if (!messaging.message?.mid || !messaging.message.text || messaging.message.is_echo || !messaging.sender?.id) return;
      events.push({ provider, eventId: messaging.message.mid, externalAccountId: entry.id || messaging.recipient?.id || "", externalThreadId: messaging.sender.id, externalMessageId: messaging.message.mid, senderId: messaging.sender.id, senderName: `عميل ${provider === "instagram" ? "Instagram" : "Messenger"}`, type: "private", text: messaging.message.text, sentAt: new Date(messaging.timestamp || Date.now()).toISOString() });
    });
    entry.changes?.forEach((change) => {
      const value = change.value; const externalId = value?.comment_id || value?.id;
      const text = value?.text || value?.message;
      if (!value || !externalId || !text) return;
      events.push({ provider, eventId: externalId, externalAccountId: entry.id || "", externalThreadId: value.parent_id || externalId, externalMessageId: externalId, senderId: value.from?.id || externalId, senderName: value.from?.name || value.from?.username || "معلق", type: "comment", text, sentAt: new Date((value.created_time || entry.time || Date.now() / 1000) * 1000).toISOString() });
    });
  });
  return events;
}
