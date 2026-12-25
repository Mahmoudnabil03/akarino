import type { AppNotification, AppState, Appointment, AssignmentHistoryEntry, Conversation, Lead, User } from "@/server/db/types";

export const ACCESS_DENIED_MESSAGE = "ليست لديك صلاحية للوصول إلى هذا السجل.";
export const ASSIGN_DENIED_MESSAGE = "تعيين أو إعادة تعيين العملاء والمحادثات متاح لمدير النظام فقط.";

// Admins always have global visibility. Managers only get global read visibility when an Admin
// explicitly grants it — the settings "كل السجلات" toggle (`canViewAll`) or the structured
// `permissions.viewAllLeads` flag. Sales agents never have global visibility.
export function hasGlobalLeadAccess(user: Pick<User, "role" | "canViewAll" | "permissions">): boolean {
  if (user.role === "admin") return true;
  if (user.role === "manager" && (user.canViewAll === true || user.permissions?.viewAllLeads === true)) return true;
  return false;
}

// Alias used by the server access policy helpers.
export function seesAll(user: User): boolean {
  return hasGlobalLeadAccess(user);
}

// Only Admins can assign, reassign, or unassign leads and customer conversations.
export function canAssignRecords(user: Pick<User, "role">): boolean {
  return user.role === "admin";
}

export function canAccessConversation(user: Pick<User, "id" | "role" | "canViewAll" | "permissions">, conversation: Pick<Conversation, "assigneeId">): boolean {
  if (hasGlobalLeadAccess(user)) return true;
  return Boolean(conversation.assigneeId && conversation.assigneeId === user.id);
}

export function assertConversationAccess(user: User, conversation: Pick<Conversation, "assigneeId">): void {
  if (!canAccessConversation(user, conversation)) {
    throw new Error("ليست لديك صلاحية للوصول إلى هذه المحادثة.");
  }
}

export function canAccessLead(user: Pick<User, "id" | "role" | "canViewAll" | "permissions">, lead: Pick<Lead, "assigneeId">): boolean {
  if (hasGlobalLeadAccess(user)) return true;
  return Boolean(lead.assigneeId && lead.assigneeId === user.id);
}

export function canAccessAppointment(user: Pick<User, "id" | "role" | "canViewAll" | "permissions">, appointment: Pick<Appointment, "agentId">): boolean {
  if (hasGlobalLeadAccess(user)) return true;
  return appointment.agentId === user.id;
}

export function assertAppointmentAccess(user: User, appointment: Pick<Appointment, "agentId">): void {
  if (!canAccessAppointment(user, appointment)) {
    throw new Error("ليست لديك صلاحية للوصول إلى هذه المعاينة.");
  }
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

// A notification addressed to a user is visible to that user only; unaddressed
// notifications are admin-visible announcements.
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
export function scopeState(state: AppState, user: User): AppState {
  const scoped = structuredClone(state);

  if (user.role === "admin") return scoped;

  const globalRead = hasGlobalLeadAccess(user);

  const conversations = globalRead ? scoped.conversations : scoped.conversations.filter((item) => canAccessConversation(user, item));
  const conversationIds = new Set(conversations.map((item) => item.id));

  const leads = globalRead ? scoped.leads : scoped.leads.filter((item) => canAccessLead(user, item));

  const appointments = globalRead ? scoped.appointments : scoped.appointments.filter((item) => canAccessAppointment(user, item));

  scoped.conversations = conversations;
  scoped.leads = leads;
  scoped.appointments = appointments;

  scoped.messages = scoped.messages.filter((item) => conversationIds.has(item.conversationId));
  scoped.drafts = scoped.drafts.filter((item) => conversationIds.has(item.conversationId));
  const draftIds = new Set(scoped.drafts.map((item) => item.id));
  // Draft-linked feedback follows the draft; manual-reply feedback follows its conversation.
  scoped.feedback = scoped.feedback.filter((item) => draftIds.has(item.draftId) || Boolean(item.conversationId && conversationIds.has(item.conversationId)));
  // Outcome signals are only visible for leads the user can see.
  const visibleLeadIds = new Set(scoped.leads.map((item) => item.id));
  scoped.learningSignals = scoped.learningSignals?.filter((item) => visibleLeadIds.has(item.leadId));

  const visibleContactIds = new Set<string>();
  conversations.forEach((item) => visibleContactIds.add(item.contactId));
  leads.forEach((item) => visibleContactIds.add(item.contactId));
  appointments.forEach((item) => visibleContactIds.add(item.contactId));
  scoped.contacts = scoped.contacts.filter((item) => visibleContactIds.has(item.id));

  // Office visits are per-agent records: without global read, only the assigned agent's visits.
  scoped.officeVisits = globalRead ? scoped.officeVisits : (scoped.officeVisits ?? []).filter((visit) => visit.agentId === user.id);

  // Saved news articles are personal: every user only ever sees their own bookmarks.
  scoped.newsBookmarks = (scoped.newsBookmarks ?? []).filter((bookmark) => bookmark.userId === user.id);

  scoped.notifications = scoped.notifications.filter((item) => canAccessNotification(user, item));

  // Audit logs stay admin-only under the server access policy.
  scoped.auditLogs = [];

  // Hide pending join requests and other members' email addresses from non-admins.
  scoped.users = scoped.users
    .filter((member) => member.active || member.id === user.id)
    .map((member) => (member.id === user.id ? member : { ...member, email: "" }));

  // Import history is manager-and-above only.
  scoped.imports = user.role === "manager" ? scoped.imports : [];

  // Keep non-admin calendar connections limited to their own account.
  scoped.calendarConnections = scoped.calendarConnections.filter((conn) => conn.userId === user.id);

  return scoped;
}

// Backwards-compatible alias for the role-scoped state loader.
export function scopeAppStateForUser(state: AppState, user: User): AppState {
  return scopeState(state, user);
}
