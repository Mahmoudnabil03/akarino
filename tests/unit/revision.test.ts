import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  getStoreRevision: vi.fn(),
}));

vi.mock("@/server/auth/session", () => ({ requireUser: mocks.requireUser }));
vi.mock("@/server/db/repository", () => ({ getStoreRevision: mocks.getStoreRevision }));

describe("revision polling", () => {
  beforeEach(() => vi.resetModules());

  it("returns only the authenticated user's store revision", async () => {
    const user = { id: "user-youssef", role: "agent" };
    mocks.requireUser.mockResolvedValue(user);
    mocks.getStoreRevision.mockResolvedValue(42);
    const { GET } = await import("@/app/api/revision/route");
    const response = await GET();
    expect(await response.json()).toEqual({ revision: 42 });
  });
});
