import { describe, expect, it } from "vitest";
import { canAccessConversation, seesAll, scopeState } from "@/server/auth/access";
import { createSeedState } from "@/server/db/seed";
import type { Conversation, User } from "@/server/db/types";

describe("access policy", () => {
  const state = createSeedState();
  const agentA = state.users.find((user) => user.id === "user-youssef") as User;
  const agentB = state.users.find((user) => user.id === "user-mariam") as User;
  const manager = state.users.find((user) => user.id === "user-sara") as User;
  const admin = state.users.find((user) => user.id === "user-ahmed") as User;

  it("keeps agent A away from agent B, unassigned records, and manager-only records", () => {
    const scoped = scopeState(state, agentA);
    expect(scoped.conversations.every((conversation) => conversation.assigneeId === agentA.id)).toBe(true);
    expect(scoped.leads.every((lead) => lead.assigneeId === agentA.id)).toBe(true);
    expect(scoped.appointments.every((appointment) => appointment.agentId === agentA.id)).toBe(true);
    expect(scoped.messages.every((message) => scoped.conversations.some((conversation) => conversation.id === message.conversationId))).toBe(true);
    expect(scoped.drafts.every((draft) => scoped.conversations.some((conversation) => conversation.id === draft.conversationId))).toBe(true);
    expect(scoped.feedback.every((feedback) => scoped.drafts.some((draft) => draft.id === feedback.draftId))).toBe(true);
    expect(scoped.contacts.every((contact) => scoped.conversations.some((conversation) => conversation.contactId === contact.id))).toBe(true);
  });

  it("treats a manager without view-all like an assigned manager", () => {
    const scoped = scopeState(state, manager);
    expect(scoped.conversations.every((conversation) => conversation.assigneeId === manager.id)).toBe(true);
    expect(scoped.leads.every((lead) => lead.assigneeId === manager.id)).toBe(true);
    expect(scoped.appointments.every((appointment) => appointment.agentId === manager.id)).toBe(true);
  });

  it("gives admins everything and lets managers optionally view all without assignment rights", () => {
    expect(seesAll(admin)).toBe(true);
    expect(scopeState(state, admin).conversations).toEqual(state.conversations);
    expect(seesAll({ ...manager, canViewAll: true })).toBe(true);
    expect(seesAll({ ...manager, canViewAll: false })).toBe(false);
  });

  it("canAccessConversation excludes unassigned records and cross-agent records", () => {
    expect(canAccessConversation(agentA, state.conversations.find((conversation) => conversation.id === "conv-mai") as Conversation)).toBe(true);
    expect(canAccessConversation(agentA, state.conversations.find((conversation) => conversation.id === "conv-nour") as Conversation)).toBe(false);
    expect(canAccessConversation(agentB, { ...state.conversations[0], assigneeId: undefined })).toBe(false);
  });

  it("redacts admin-only state and preserves manager imports", () => {
    const agentScoped = scopeState(state, agentA);
    expect(agentScoped.auditLogs).toEqual([]);
    expect(agentScoped.calendarConnections.every((connection) => connection.userId === agentA.id)).toBe(true);
    expect(agentScoped.users.every((user) => user.id === agentA.id || user.email === "")).toBe(true);
    expect(agentScoped.imports).toEqual([]);

    const managerScoped = scopeState(state, manager);
    expect(managerScoped.auditLogs).toEqual([]);
    expect(managerScoped.imports).toEqual(state.imports);
  });
});
