import { rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createSeedState } from "@/server/db/seed";

// Isolate store resets from the developer's data/local-store.json. local-store.ts reads
// LOCAL_DATA_FILE at import time and this suite dynamically imports the repository after
// resetModules(), so setting it at module scope (before any import executes) is sufficient.
const isolatedStore = path.join(os.tmpdir(), `akarino-lead-distribution-${process.pid}.json`);
process.env.LOCAL_DATA_FILE = isolatedStore;

afterAll(() => {
  try { rmSync(isolatedStore, { force: true }); } catch { /* best effort */ }
});

const mocks = vi.hoisted(() => ({ requireUser: vi.fn() }));

vi.mock("@/server/auth/session", () => ({ requireUser: mocks.requireUser }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

describe("lead distribution", () => {
  beforeEach(() => {
    vi.resetModules();
    delete process.env.DEMO_MODE;
  });

  it("creates simulator leads unassigned and leaves only an admin notification", async () => {
    const state = createSeedState();
    const admin = state.users.find((user) => user.id === "user-ahmed")!;
    mocks.requireUser.mockResolvedValue(admin);

    const repository = await import("@/server/db/repository");
    await repository.resetDemoStore();
    const { simulateIncomingAction } = await import("@/server/actions/conversations");
    const result = await simulateIncomingAction({ name: "عميل جديد", text: "عايز شقة", type: "private" });

    expect(result.ok).toBe(true);
    const stored = await repository.readStore();
    const conversation = stored.conversations.find((item) => item.id === result.id);
    expect(conversation?.assigneeId).toBeUndefined();
    expect(stored.leads.find((item) => item.conversationId === result.id)?.assigneeId).toBeUndefined();
    expect(stored.notifications.filter((notification) => notification.userId === undefined)).not.toHaveLength(0);
  });

  it("refuses the simulator for non-admin users", async () => {
    const state = createSeedState();
    const agent = state.users.find((user) => user.id === "user-youssef")!;
    mocks.requireUser.mockResolvedValue(agent);

    const repository = await import("@/server/db/repository");
    await repository.resetDemoStore();
    const { simulateIncomingAction } = await import("@/server/actions/conversations");
    const result = await simulateIncomingAction({ name: "عميل جديد", text: "عايز شقة", type: "private" });

    expect(result.ok).toBe(false);
  });

  it("hard-disables the simulator when demo mode is off (production)", async () => {
    process.env.DEMO_MODE = "false";
    const state = createSeedState();
    const admin = state.users.find((user) => user.id === "user-ahmed")!;
    mocks.requireUser.mockResolvedValue(admin);

    const repository = await import("@/server/db/repository");
    await repository.resetDemoStore();
    const { simulateIncomingAction } = await import("@/server/actions/conversations");
    const before = (await repository.readStore()).conversations.length;
    const result = await simulateIncomingAction({ name: "عميل جديد", text: "عايز شقة", type: "private" });

    expect(result.ok).toBe(false);
    const after = (await repository.readStore()).conversations.length;
    expect(after).toBe(before);
  });

  it("allows only admins to assign, reassign, and return leads to the queue", async () => {
    const state = createSeedState();
    const agent = state.users.find((user) => user.id === "user-youssef")!;
    const manager = state.users.find((user) => user.id === "user-sara")!;
    const admin = state.users.find((user) => user.id === "user-ahmed")!;
    const repository = await import("@/server/db/repository");
    const { assignConversationAction } = await import("@/server/actions/conversations");

    await repository.resetDemoStore();
    mocks.requireUser.mockImplementation(async (roles?: string[]) => {
      if (roles && !roles.includes(agent.role)) throw new Error("unauthorized");
      return agent;
    });
    expect((await assignConversationAction("conv-mai", "user-mariam")).ok).toBe(false);

    await repository.resetDemoStore();
    mocks.requireUser.mockImplementation(async (roles?: string[]) => {
      if (roles && !roles.includes(manager.role)) throw new Error("unauthorized");
      return manager;
    });
    expect((await assignConversationAction("conv-mai", "user-mariam")).ok).toBe(false);

    await repository.resetDemoStore();
    mocks.requireUser.mockResolvedValue(admin);
    expect((await assignConversationAction("conv-mai", "user-mariam")).ok).toBe(true);
    const stored = await repository.readStore();
    expect(stored.conversations.find((item) => item.id === "conv-mai")?.assigneeId).toBe("user-mariam");
    expect(stored.leads.find((item) => item.conversationId === "conv-mai")?.assigneeId).toBe("user-mariam");
    expect(stored.auditLogs.some((entry) => entry.action === "conversation.assigned")).toBe(true);
    expect(stored.notifications.some((notification) => notification.userId === "user-mariam")).toBe(true);

    expect((await assignConversationAction("conv-mai", null)).ok).toBe(true);
    const queued = await repository.readStore();
    expect(queued.conversations.find((item) => item.id === "conv-mai")?.assigneeId).toBeUndefined();
    expect(queued.leads.find((item) => item.conversationId === "conv-mai")?.assigneeId).toBeUndefined();
  });

  it("lets admins grant manager view-all and disabling a member queues open leads", async () => {
    const state = createSeedState();
    const admin = state.users.find((user) => user.id === "user-ahmed")!;
    const manager = state.users.find((user) => user.id === "user-sara")!;
    mocks.requireUser.mockResolvedValue(admin);

    const repository = await import("@/server/db/repository");
    await repository.resetDemoStore();
    const settings = await import("@/server/actions/settings");
    expect((await settings.setViewAllAction(manager.id, true)).ok).toBe(true);
    let stored = await repository.readStore();
    expect(stored.users.find((user) => user.id === manager.id)?.canViewAll).toBe(true);

    const { toggleTeamMemberAction } = settings;
    expect((await toggleTeamMemberAction("user-mariam")).ok).toBe(true);
    stored = await repository.readStore();
    expect(stored.users.find((user) => user.id === "user-mariam")?.active).toBe(false);
    expect(stored.leads.filter((lead) => lead.assigneeId === "user-mariam")).toHaveLength(0);
  });
});
