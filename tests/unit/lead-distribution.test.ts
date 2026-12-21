import { beforeEach, describe, expect, it, vi } from "vitest";
import { createSeedState } from "@/server/db/seed";

const mocks = vi.hoisted(() => ({ requireUser: vi.fn() }));

vi.mock("@/server/auth/session", () => ({ requireUser: mocks.requireUser }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

describe("lead distribution", () => {
  beforeEach(() => {
    vi.resetModules();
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
});
