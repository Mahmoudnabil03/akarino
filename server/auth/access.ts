import type { AppNotification, AppState, Appointment, AssignmentHistoryEntry, Conversation, Lead, User } from "@/server/db/types";

export const ACCESS_DENIED_MESSAGE = "ليست لديك صلاحية للوصول إلى هذا السجل.";
export const ASSIGN_DENIED_MESSAGE = "تعيين أو إعادة تعيين العملاء والمحادثات متاح لمدير النظام فقط.";

// Admins always have global visibility. Managers only get global read visibility when an Admin
// explicitly grants `permissions.viewAllLeads`. Sales agents never have global visibility.
export function hasGlobalLeadAccess(user: Pick<User, "role" | "permissions">): boolean {
  if (user.role === "admin") return true;
  if (user.role === "manager" && user.permissions?.viewAllLeads === true) return true;
  return false;
}

// Only Admins can assign, reassign, or unassign leads and customer conversations.
export function canAssignRecords(user: Pick<User, "role">): boolean {
  return user.role === "admin";
}

export function canAccessConversation(user: Pick<User, "id" | "role" | "permissions">, conversation: Pick<Conversation, "assigneeId">): boolean {
  if (hasGlobalLeadAccess(user)) return true;
  return Boolean(conversation.assigneeId && conversation.assigneeId === user.id);
}

export function canAccessLead(user: Pick<User, "id" | "role" | "permissions">, lead: Pick<Lead, "assigneeId">): boolean {
  if (hasGlobalLeadAccess(user)) return true;
  return Boolean(lead.assigneeId && lead.assigneeId === user.id);
}

export function canAccessAppointment(user: Pick<User, "id" | "role" | "permissions">, appointment: Pick<Appointment, "agentId">): boolean {
  if (hasGlobalLeadAccess(user)) return true;
  return appointment.agentId === user.id;
}

// Mutating a conversation (replying, approving/rejecting drafts, adding notes, changing AI mode)
// requires either Admin role or being the currently assigned owner. A manager granted read-only
// global visibility cannot modify someone else's or an unassigned conversation.
export function canMutateConversation(user: Pick<User, "id" | "role">, conversation: Pick<Conversation, "assigneeId">): boolean {
  if (user.role === "admin") return true;
  return Boolean(conversation.assigneeId && conversation.assigneeId === user.id);
}

export function canMutateLead(user: Pick<User, "id" | "role">, lead: Pick<Lead, "assigneeId">): boolean {
  if (user.role === "admin") return true;
  return Boolean(lead.assigneeId && lead.assigneeId === user.id);
}

export function canAccessNotification(user: Pick<User, "id" | "role">, notification: Pick<AppNotification, "userId">): boolean {
  if (notification.userId) return notification.userId === user.id;
  return user.role === "admin";
}

export function assignmentStatus(record: { assigneeId?: string }): "assigned" | "unassigned" {
  return record.assigneeId ? "assigned" : "unassigned";
}

export interface AssignmentRecord {
  assigneeId?: string;
  assignedBy?: string;
  assignedAt?: string;
  assignmentHistory?: AssignmentHistoryEntry[];
}

// Applies an assignment change to a lead or conversation: updates the current
// assignment fields and appends a bounded entry to the record's history.
// Passing undefined as the assignee unassigns the record. Pure record mutation,
// shared by the lead and conversation assignment actions.
export function appendAssignmentHistory<T extends AssignmentRecord>(
  record: T,
  toAssigneeId: string | undefined,
  assignedBy: string,
  timestamp: string,
): void {
  const fromAssigneeId = record.assigneeId;
  record.assigneeId = toAssigneeId;
  record.assignedBy = assignedBy;
  record.assignedAt = timestamp;
  const history = [...(record.assignmentHistory || []), { fromAssigneeId, toAssigneeId, assignedBy, assignedAt: timestamp }];
  record.assignmentHistory = history.slice(-50);
}

// Filters an AppState down to strictly what the authenticated user is allowed to see.
// This runs on the server before any data is passed to React Server/Client Components or APIs.
export function scopeAppStateForUser(state: AppState, user: User): AppState {
  if (user.role === "admin") return state;

  const globalRead = hasGlobalLeadAccess(user);
  const conversations = globalRead ? state.conversations : state.conversations.filter((item) => canAccessConversation(user, item));
  const conversationIds = new Set(conversations.map((item) => item.id));

  const leads = globalRead ? state.leads : state.leads.filter((item) => canAccessLead(user, item));
  const leadIds = new Set(leads.map((item) => item.id));

  const appointments = globalRead
    ? state.appointments
    : state.appointments.filter((item) => canAccessAppointment(user, item) || (item.conversationId ? conversationIds.has(item.conversationId) : false));
  const appointmentIds = new Set(appointments.map((item) => item.id));

  const messages = globalRead ? state.messages : state.messages.filter((item) => conversationIds.has(item.conversationId));
  const drafts = globalRead ? state.drafts : state.drafts.filter((item) => conversationIds.has(item.conversationId));
  const draftIds = new Set(drafts.map((item) => item.id));
  const feedback = globalRead ? state.feedback : state.feedback.filter((item) => draftIds.has(item.draftId));

  const visibleContactIds = new Set<string>();
  conversations.forEach((item) => visibleContactIds.add(item.contactId));
  leads.forEach((item) => visibleContactIds.add(item.contactId));
  appointments.forEach((item) => visibleContactIds.add(item.contactId));
  const contacts = globalRead ? state.contacts : state.contacts.filter((item) => visibleContactIds.has(item.id));

  const notifications = state.notifications.filter((item) => canAccessNotification(user, item));

  const auditLogs = state.auditLogs.filter((log) => {
    if (log.actorId === user.id) return true;
    if (conversationIds.has(log.entityId) || leadIds.has(log.entityId) || appointmentIds.has(log.entityId) || draftIds.has(log.entityId)) return true;
    const convId = typeof log.metadata.conversationId === "string" ? log.metadata.conversationId : "";
    return Boolean(convId && conversationIds.has(convId));
  });

  // Hide pending join requests and other members' email addresses from non-admins.
  const users = state.users
    .filter((member) => member.active || member.id === user.id)
    .map((member) => (member.id === user.id ? member : { ...member, email: "" }));

  return {
    ...state,
    users,
    contacts,
    conversations,
    messages,
    leads,
    drafts,
    feedback,
    appointments,
    notifications,
    auditLogs,
    // Keep non-admin calendar connections limited to their own account.
    calendarConnections: state.calendarConnections.filter((conn) => conn.userId === user.id),
  };
}
