import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const temporaryFile = path.join(process.cwd(), "data", `test-production-${process.pid}.json`);

beforeEach(() => {
  vi.resetModules();
  process.env.LOCAL_DATA_FILE = temporaryFile;
  delete process.env.PRODUCTION_ADMIN_EMAIL;
});
afterEach(() => { try { fs.rmSync(temporaryFile, { force: true }); } catch { /* best-effort cleanup */ } });

describe("production initialization", () => {
  it("requires an administrator email and creates an empty workspace", async () => {
    process.env.PRODUCTION_ADMIN_EMAIL = "admin@example.com";
    process.env.PRODUCTION_ADMIN_NAME = "Production Admin";
    process.env.ORGANIZATION_NAME = "Example Sales";
    const { createProductionStore } = await import("@/server/db/production-store");
    const store = createProductionStore();
    expect(store.organization.name).toBe("Example Sales");
    expect(store.users).toHaveLength(1);
    expect(store.users[0].role).toBe("admin");
    expect(store.listings).toHaveLength(0);
    expect(store.conversations).toHaveLength(0);
    expect(store.messages).toHaveLength(0);
    expect(store.drafts).toHaveLength(0);
    expect(store.automation.globalEnabled).toBe(false);
    // Production workspaces are real-channel only: the development simulator must never
    // appear as a channel after initialization.
    expect(store.channels.some((channel) => channel.provider === "simulator")).toBe(false);
  });

  it("rejects production initialization without an administrator email", async () => {
    const { createProductionStore } = await import("@/server/db/production-store");
    expect(() => createProductionStore()).toThrow(/PRODUCTION_ADMIN_EMAIL/);
  });
});

describe("retention", () => {
  it("removes customer records older than the configured retention period", async () => {
    const { resetDemoStore, transact } = await import("@/server/db/repository");
    await resetDemoStore();
    const old = new Date(Date.now() - 45 * 86_400_000).toISOString();
    await transact((store) => {
      store.organization.retentionDays = 30;
      store.contacts.forEach((contact) => { contact.createdAt = old; });
      store.conversations.forEach((conversation) => { conversation.lastMessageAt = old; conversation.createdAt = old; });
      store.messages.forEach((message) => { message.createdAt = old; });
      store.leads.forEach((lead) => { lead.updatedAt = old; });
      store.appointments.forEach((appointment) => { appointment.updatedAt = old; appointment.start = old; appointment.end = old; });
    });
    const { runRetention } = await import("@/server/privacy/retention");
    const result = await runRetention();
    expect(result.contactsRemoved).toBeGreaterThan(0);
    expect(result.conversationsRemoved).toBeGreaterThan(0);
    expect(result.messagesRemoved).toBeGreaterThan(0);
  });
});
