import type { AppState, Appointment, Conversation, User } from "@/server/db/types";

export function seesAll(user: User): boolean {
  return user.role === "admin" || (user.role === "manager" && user.canViewAll === true);
}

export function canAccessConversation(user: User, conversation: Conversation): boolean {
  if (seesAll(user)) return true;
  return Boolean(conversation.assigneeId && conversation.assigneeId === user.id);
}

export function assertConversationAccess(user: User, conversation: Conversation): void {
  if (!canAccessConversation(user, conversation)) {
    throw new Error("ليست لديك صلاحية للوصول إلى هذه المحادثة.");
  }
}

export function assertAppointmentAccess(user: User, appointment: Appointment): void {
  if (!seesAll(user) && appointment.agentId !== user.id) {
    throw new Error("ليست لديك صلاحية للوصول إلى هذه المعاينة.");
  }
}

export function scopeState(state: AppState, user: User): AppState {
  const scoped = structuredClone(state);

  if (user.role === "admin") return scoped;

  const canViewAll = seesAll(user);
  const conversations = canViewAll
    ? scoped.conversations
    : scoped.conversations.filter((conversation) => conversation.assigneeId === user.id);
  const leads = canViewAll
    ? scoped.leads
    : scoped.leads.filter((lead) => lead.assigneeId === user.id);
  const appointments = canViewAll
    ? scoped.appointments
    : scoped.appointments.filter((appointment) => appointment.agentId === user.id);

  const conversationIds = new Set(conversations.map((conversation) => conversation.id));
  const draftIds = new Set<string>();
  const allowedDrafts = scoped.drafts.filter((draft) => conversationIds.has(draft.conversationId));
  allowedDrafts.forEach((draft) => draftIds.add(draft.id));

  const contactIds = new Set<string>();
  conversations.forEach((conversation) => contactIds.add(conversation.contactId));
  leads.forEach((lead) => contactIds.add(lead.contactId));
  appointments.forEach((appointment) => contactIds.add(appointment.contactId));

  scoped.conversations = conversations;
  scoped.leads = leads;
  scoped.appointments = appointments;
  scoped.messages = scoped.messages.filter((message) => conversationIds.has(message.conversationId));
  scoped.drafts = allowedDrafts;
  scoped.feedback = scoped.feedback.filter((feedback) => draftIds.has(feedback.draftId));
  scoped.contacts = scoped.contacts.filter((contact) => contactIds.has(contact.id));
  scoped.auditLogs = [];
  scoped.calendarConnections = scoped.calendarConnections.filter((connection) => connection.userId === user.id);
  scoped.users = scoped.users.map((member) => member.id === user.id ? { ...member } : { ...member, email: "" });
  scoped.imports = user.role === "manager" ? scoped.imports : [];
  scoped.notifications = scoped.notifications.filter((notification) => notification.userId === user.id);

  return scoped;
}
