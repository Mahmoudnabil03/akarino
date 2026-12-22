import { describe, expect, it } from "vitest";
import { assertConversationAccess } from "@/server/auth/access";
import { createSeedState } from "@/server/db/seed";

describe("server action conversation access", () => {
  const state = createSeedState();
  const agentA = state.users.find((user) => user.id === "user-youssef")!;
  const agentB = state.users.find((user) => user.id === "user-mariam")!;
  const admin = state.users.find((user) => user.id === "user-ahmed")!;
  const conversationA = state.conversations.find((conversation) => conversation.id === "conv-mai")!;

  it("refuses agent B and allows agent A and admin", () => {
    expect(() => assertConversationAccess(agentA, conversationA)).not.toThrow();
    expect(() => assertConversationAccess(agentB, conversationA)).toThrow();
    expect(() => assertConversationAccess(admin, conversationA)).not.toThrow();
  });

  it("refuses unassigned and cross-assignee records", () => {
    expect(() => assertConversationAccess(agentA, { ...conversationA, assigneeId: undefined })).toThrow();
    expect(() => assertConversationAccess(agentA, { ...conversationA, assigneeId: "user-mariam" })).toThrow();
  });
});
