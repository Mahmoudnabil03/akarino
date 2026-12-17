import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

beforeEach(() => {
  vi.resetModules();
  process.env.INTERNAL_JOBS_SECRET = "test-internal-secret";
});

describe("internal job authorization", () => {
  it("accepts the configured bearer secret", async () => {
    const { isInternalAuthorized } = await import("@/server/auth/internal");
    const request = new NextRequest("http://localhost/api/internal/jobs/retention", { method: "POST", headers: { Authorization: "Bearer test-internal-secret" } });
    expect(isInternalAuthorized(request)).toBe(true);
  });

  it("rejects missing and incorrect secrets", async () => {
    const { isInternalAuthorized } = await import("@/server/auth/internal");
    expect(isInternalAuthorized(new NextRequest("http://localhost/api/internal/jobs/retention", { method: "POST" }))).toBe(false);
    expect(isInternalAuthorized(new NextRequest("http://localhost/api/internal/jobs/retention", { method: "POST", headers: { Authorization: "Bearer wrong" } }))).toBe(false);
  });
});
