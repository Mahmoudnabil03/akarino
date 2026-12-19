import type { NormalizedIncoming } from "../types";

type MetaChangeValue = {
  id?: string;
  comment_id?: string;
  text?: string;
  message?: string;
  created_time?: number;
  from?: { id?: string; username?: string; name?: string };
  parent_id?: string;
  // WhatsApp Cloud API fields
  messaging_product?: string;
  metadata?: { display_phone_number?: string; phone_number_id?: string };
  contacts?: Array<{ profile?: { name?: string }; wa_id?: string }>;
  messages?: Array<{ from?: string; id?: string; timestamp?: string; type?: string; text?: { body?: string } }>;
};

type MetaBody = {
  object?: string;
  entry?: Array<{
    id?: string;
    time?: number;
    messaging?: Array<{ sender?: { id?: string }; recipient?: { id?: string }; timestamp?: number; message?: { mid?: string; text?: string; is_echo?: boolean } }>;
    changes?: Array<{ field?: string; value?: MetaChangeValue }>;
  }>;
};

// Routes a raw Meta webhook payload to the correct platform normalizer based on its `object`
// field, producing the common NormalizedIncoming shape consumed by the AI response logic.
export function normalizeMetaPayload(payload: unknown): NormalizedIncoming[] {
  if (!payload || typeof payload !== "object") return [];
  const body = payload as MetaBody;
  if (body.object === "whatsapp_business_account") return normalizeWhatsApp(body);
  return normalizePage(body);
}

function normalizeWhatsApp(body: MetaBody): NormalizedIncoming[] {
  const events: NormalizedIncoming[] = [];
  body.entry?.forEach((entry) => {
    entry.changes?.forEach((change) => {
      const value = change.value;
      if (!value?.messages) return;
      const phoneNumberId = value.metadata?.phone_number_id || entry.id || "";
      const names = new Map((value.contacts || []).map((contact) => [contact.wa_id || "", contact.profile?.name || ""]));
      value.messages.forEach((message) => {
        if (!message.id || !message.from) return;
        const text = message.text?.body || "";
        if (!text) return; // only text messages feed the AI reply flow
        events.push({
          provider: "whatsapp",
          eventId: message.id,
          externalAccountId: phoneNumberId,
          externalThreadId: message.from,
          externalMessageId: message.id,
          senderId: message.from,
          senderName: names.get(message.from) || message.from,
          type: "private",
          text,
          sentAt: message.timestamp ? new Date(Number(message.timestamp) * 1000).toISOString() : new Date().toISOString(),
        });
      });
    });
  });
  return events;
}

function normalizePage(body: MetaBody): NormalizedIncoming[] {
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
