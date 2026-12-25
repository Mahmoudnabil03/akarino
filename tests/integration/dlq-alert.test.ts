import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const temporaryFile = path.join(process.cwd(), "data", `test-dlq-alert-${process.pid}.json`);

function alertRequest(body?: unknown, authorized = true): NextRequest {
  return new NextRequest("http://localhost/api/internal/jobs/dlq-alert", {
    method: "POST",
    headers: authorized ? { Authorization: "Bearer test-internal-secret" } : {},
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.resetModules();
  process.env.LOCAL_DATA_FILE = temporaryFile;
  process.env.INTERNAL_JOBS_SECRET = "test-internal-secret";
});
afterEach(() => { try { fs.rmSync(temporaryFile, { force: true }); } catch { /* best-effort cleanup */ } });

describe("dead-letter queue alert", () => {
  it("rejects unauthenticated callers", async () => {
    const { POST } = await import("@/app/api/internal/jobs/dlq-alert/route");
    const response = await POST(alertRequest({ count: 1 }, false));
    expect(response.status).toBe(401);
  });

  it("creates an admin notification and audit entry for authorized reports", async () => {
    const { resetDemoStore, readStore } = await import("@/server/db/repository"); await resetDemoStore();
    const { POST } = await import("@/app/api/internal/jobs/dlq-alert/route");
    const response = await POST(alertRequest({ queue: "akarino-webhooks-dlq", count: 2, messages: [{ provider: "whatsapp", receivedAt: "2026-12-25T10:00:00.000Z", attempts: 6 }] }));
    expect(response.status).toBe(200);
    const store = await readStore();
    const notification = store.notifications.find((entry) => entry.title === "فشل نهائي في معالجة ويبهوك");
    expect(notification).toBeTruthy();
    expect(notification?.kind).toBe("warning");
    expect(notification?.userId).toBeUndefined();
    expect(store.auditLogs.some((entry) => entry.action === "jobs.dead_letter_alert")).toBe(true);
  });

  it("rejects malformed JSON", async () => {
    const { POST } = await import("@/app/api/internal/jobs/dlq-alert/route");
    const response = await POST(new NextRequest("http://localhost/api/internal/jobs/dlq-alert", { method: "POST", headers: { Authorization: "Bearer test-internal-secret" }, body: "{not-json" }));
    expect(response.status).toBe(400);
  });
});