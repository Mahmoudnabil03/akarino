import { beforeEach, describe, expect, it, vi } from "vitest";
import { createSeedState } from "@/server/db/seed";
import { scopeState } from "@/server/auth/access";

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  getAppState: vi.fn(),
}));

vi.mock("@/server/auth/session", () => ({ requireUser: mocks.requireUser }));
vi.mock("@/server/db/repository", () => ({ getAppState: mocks.getAppState }));

describe("analytics export access", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it("counts only the signed-in agent's leads", async () => {
    const state = createSeedState();
    const agent = state.users.find((user) => user.id === "user-youssef")!;
    mocks.requireUser.mockResolvedValue(agent);
    mocks.getAppState.mockImplementation(async (user) => scopeState(state, user));

    const { GET } = await import("@/app/api/analytics/export/route");
    const response = await GET(new Request("http://localhost/api/analytics/export?days=30"));
    const csv = await response.text();

    expect(mocks.getAppState).toHaveBeenCalledWith(agent);
    expect(csv).toContain('"messenger","1"');
  });
});
