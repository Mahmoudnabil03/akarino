import { afterAll, describe, expect, it } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const directory = await mkdtemp(join(tmpdir(), "akarino-note-test-"));
process.env.LOCAL_DATA_FILE = join(directory, "store.json");
const { readLocalStore, transactLocal } = await import("@/server/db/local-store");
afterAll(async () => { await rm(directory, { recursive: true, force: true }); });

describe("note persistence", () => {
  it("retains existing and new notes when the store is reloaded", async () => {
    const before = await readLocalStore();
    const conversationId = before.conversations[0].id;
    const original = before.messages.filter(item => item.kind === "note").length;
    await transactLocal(store => {
      for (const [index, text] of ["First note", "Second note"].entries()) {
        store.messages.push({ id: `test-note-${index}`, organizationId: store.organization.id, conversationId, kind: "note", direction: "outgoing", delivery: "received", authorId: store.users[0].id, text, createdAt: new Date().toISOString() });
      }
    });
    const refreshed = await readLocalStore();
    expect(refreshed.messages.filter(item => item.kind === "note")).toHaveLength(original + 2);
    expect(refreshed.messages.filter(item => item.id.startsWith("test-note-")).map(item => item.text)).toEqual(["First note", "Second note"]);
  });
});
