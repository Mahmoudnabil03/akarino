import { describe, expect, it } from "vitest";
import { buildRecordRows, applyRecordRows } from "@/server/db/d1-store";
import { createSeedState } from "@/server/db/seed";

describe("D1 record storage", () => {
  it("round trips a store as collection records", () => {
    const store = createSeedState();
    const rows = buildRecordRows(store);
    expect(rows.length).toBeGreaterThan(20);

    const restored = applyRecordRows(createSeedState(), rows);
    expect(restored.contacts).toEqual(store.contacts);
    expect(restored.conversations).toEqual(store.conversations);
    expect(restored.revision).toBe(store.revision);
  });

  it("stores total data outside a single payload", () => {
    const store = createSeedState();
    store.contacts = Array.from({ length: 250 }, (_, index) => ({
      ...store.contacts[0],
      id: `contact-large-${index}`,
      name: `عميل ${index} ${"x".repeat(10_000)}`,
    }));
    const rows = buildRecordRows(store);
    expect(rows.length).toBeGreaterThan(250);
    expect(rows.every((row) => row.data.length < 2_100_000)).toBe(true);
  });
});
