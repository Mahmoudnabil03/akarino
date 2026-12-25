import "server-only";
import { audit, readStore, transact } from "@/server/db/repository";

export type RetentionResult = {
  cutoff: string;
  contactsRemoved: number;
  conversationsRemoved: number;
  messagesRemoved: number;
  webhookEventsRemoved: number;
};

export async function runRetention(): Promise<RetentionResult> {
  const snapshot = await readStore();
  const cutoffMs = Date.now() - snapshot.organization.retentionDays * 86_400_000;
  const cutoff = new Date(cutoffMs).toISOString();
  const latestByContact = new Map<string, string>();
  const consider = (contactId: string | undefined, value: string | undefined) => {
    if (!contactId || !value) return;
    const current = latestByContact.get(contactId);
    if (!current || value > current) latestByContact.set(contactId, value);
  };
  for (const contact of snapshot.contacts) latestByContact.set(contact.id, contact.createdAt);
  for (const conversation of snapshot.conversations) consider(conversation.contactId, conversation.lastMessageAt);
  for (const message of snapshot.messages) {
    const conversation = snapshot.conversations.find((item) => item.id === message.conversationId);
    consider(conversation?.contactId, message.createdAt);
  }
  for (const appointment of snapshot.appointments) consider(appointment.contactId, appointment.updatedAt);
  const expiredContactIds = new Set([...latestByContact.entries()].filter(([, latest]) => latest < cutoff).map(([contactId]) => contactId));
  if (!expiredContactIds.size && !snapshot.secrets.webhookEvents.some((event) => event.status === "processed" && event.receivedAt < cutoff)) {
    return { cutoff, contactsRemoved: 0, conversationsRemoved: 0, messagesRemoved: 0, webhookEventsRemoved: 0 };
  }
  const result: RetentionResult = { cutoff, contactsRemoved: 0, conversationsRemoved: 0, messagesRemoved: 0, webhookEventsRemoved: 0 };
  await transact((store) => {
    const conversationIds = new Set(store.conversations.filter((item) => expiredContactIds.has(item.contactId)).map((item) => item.id));
    const draftIds = new Set(store.drafts.filter((item) => conversationIds.has(item.conversationId)).map((item) => item.id));
    const messageCount = store.messages.filter((item) => conversationIds.has(item.conversationId)).length;
    store.messages = store.messages.filter((item) => !conversationIds.has(item.conversationId));
    store.drafts = store.drafts.filter((item) => !conversationIds.has(item.conversationId));
    // Draft-linked and conversation-linked (manual-reply) feedback both leave with the customer.
    store.feedback = store.feedback.filter((item) => !draftIds.has(item.draftId) && !(item.conversationId && conversationIds.has(item.conversationId)));
    result.conversationsRemoved = conversationIds.size;
    result.messagesRemoved = messageCount;
    const expiredLeadIds = new Set(store.leads.filter((item) => expiredContactIds.has(item.contactId)).map((item) => item.id));
    store.conversations = store.conversations.filter((item) => !conversationIds.has(item.id));
    store.leads = store.leads.filter((item) => !expiredContactIds.has(item.contactId));
    store.appointments = store.appointments.filter((item) => !expiredContactIds.has(item.contactId));
    // Outcome learning signals tied to the removed leads/conversations are deleted too.
    store.learningSignals = (store.learningSignals || []).filter((item) => !expiredLeadIds.has(item.leadId) && !(item.conversationId && conversationIds.has(item.conversationId)));
    result.contactsRemoved = store.contacts.filter((item) => expiredContactIds.has(item.id)).length;
    store.contacts = store.contacts.filter((item) => !expiredContactIds.has(item.id));
    const beforeWebhookCount = store.secrets.webhookEvents.length;
    store.secrets.webhookEvents = store.secrets.webhookEvents.filter((event) => !(event.status === "processed" && event.receivedAt < cutoff));
    result.webhookEventsRemoved = beforeWebhookCount - store.secrets.webhookEvents.length;
    audit(store, { actorId: "system", action: "privacy.retention_executed", entityType: "organization", entityId: store.organization.id, metadata: { ...result } });
  });
  return result;
}
