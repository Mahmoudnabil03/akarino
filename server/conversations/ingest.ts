import "server-only";
import type { NormalizedIncoming } from "@/server/channels";
import { createDraft } from "./drafts";
import { audit, id, now, transact } from "@/server/db/repository";

export async function ingestNormalizedIncoming(event: NormalizedIncoming): Promise<{ duplicate: boolean; conversationId: string; messageId?: string }> {
  const prepared = await transact((store) => {
    const duplicate = store.messages.some((message) => message.externalId === event.externalMessageId && store.conversations.find((conversation) => conversation.id === message.conversationId)?.provider === event.provider);
    if (duplicate) return { duplicate: true, conversationId: "" };
    let contact = store.contacts.find((item) => item.username === event.senderId);
    if (!contact) {
      contact = { id: id("contact"), organizationId: store.organization.id, name: event.senderName || event.senderId, username: event.senderId, consentToContact: event.type === "private", avatarColor: "#79A99E", createdAt: now() };
      store.contacts.unshift(contact);
    }
    let conversation = store.conversations.find((item) => item.provider === event.provider && item.externalThreadId === event.externalThreadId && item.type === event.type);
    if (!conversation) {
      conversation = { id: id("conv"), organizationId: store.organization.id, contactId: contact.id, provider: event.provider, type: event.type, externalThreadId: event.externalThreadId, externalAccountId: event.externalAccountId || undefined, status: "open", aiMode: "supervised", unread: 0, version: 0, lastMessageAt: event.sentAt, replyWindowEndsAt: event.type === "private" ? new Date(Date.now() + 23 * 3600000).toISOString() : undefined, createdAt: event.sentAt };
      store.conversations.unshift(conversation);
    } else if (event.externalAccountId && !conversation.externalAccountId) {
      // Backfill the business/account identifier (e.g. WhatsApp phone_number_id) needed for outbound sends.
      conversation.externalAccountId = event.externalAccountId;
    }
    store.drafts.filter((draft) => draft.conversationId === conversation!.id && draft.status === "pending").forEach((draft) => { draft.status = "stale"; });
    const message = { id: id("msg"), organizationId: store.organization.id, conversationId: conversation.id, externalId: event.externalMessageId, direction: "incoming" as const, kind: "text" as const, text: event.text, delivery: "received" as const, createdAt: event.sentAt };
    store.messages.push(message);
    conversation.version += 1; conversation.unread += 1; conversation.lastMessageAt = event.sentAt; conversation.status = "open";
    if (!store.leads.some((lead) => lead.conversationId === conversation!.id)) store.leads.unshift({ id: id("lead"), organizationId: store.organization.id, contactId: contact.id, conversationId: conversation.id, currency: "EGP", preferredAreas: [], qualification: "new", source: event.provider, updatedAt: now() });
    const channel = store.channels.find((item) => item.provider === event.provider);
    if (channel) { channel.status = "connected"; channel.lastSyncAt = now(); }
    audit(store, { actorId: "system", action: "webhook.message_ingested", entityType: "message", entityId: message.id, metadata: { provider: event.provider, externalEventId: event.eventId } });
    store.notifications.unshift({
      id: id("notice"),
      organizationId: store.organization.id,
      userId: conversation.assigneeId,
      title: "رسالة واردة جديدة",
      detail: `${event.senderName || event.senderId} — ${event.provider}`,
      kind: "review",
      href: `/inbox?conversation=${conversation.id}`,
      read: false,
      createdAt: now(),
    });
    return { duplicate: false, conversationId: conversation.id, messageId: message.id, aiMode: conversation.aiMode };
  });
  if (!prepared.duplicate && prepared.messageId && prepared.aiMode === "supervised") await createDraft(prepared.conversationId, prepared.messageId, "system");
  return { duplicate: prepared.duplicate, conversationId: prepared.conversationId, messageId: prepared.messageId };
}

export async function markWebhookProcessed(externalEventId: string, error?: string): Promise<void> {
  await transact((store) => {
    const record = store.secrets.webhookEvents.find((item) => item.externalEventId === externalEventId);
    if (record) { record.status = error ? "failed" : "processed"; record.error = error; record.processedAt = now(); if (error) record.rawPayload = "[REDACTED_AFTER_FAILURE]"; }
  });
}
