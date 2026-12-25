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

  it("persists office visits and development news as record rows", () => {
    const store = createSeedState();
    store.officeVisits = [{
      id: "visit-1", organizationId: store.organization.id, contactId: store.contacts[0].id,
      agentId: store.users[0].id, location: "المقر الرئيسي", start: "2026-12-22T09:00:00.000Z",
      durationMinutes: 30, status: "confirmed", createdAt: "2026-12-21T09:00:00.000Z", updatedAt: "2026-12-21T09:00:00.000Z",
    }];
    store.developmentNews = { articles: [], failedPublishers: [], lastAttemptAt: "2026-12-21T09:00:00.000Z" };

    const rows = buildRecordRows(store);
    expect(rows.some((row) => row.collection === "officeVisits" && row.id === "visit-1")).toBe(true);
    expect(rows.some((row) => row.collection === "developmentNews")).toBe(true);

    const restored = applyRecordRows(createSeedState(), rows);
    expect(restored.officeVisits).toEqual(store.officeVisits);
    expect(restored.developmentNews).toEqual(store.developmentNews);
  });

  it("persists news bookmarks as record rows", () => {
    const store = createSeedState();
    store.newsBookmarks = [{
      id: "newsmark-1", userId: store.users[0].id, url: "https://example.com/a",
      headline: "مشروع جديد في القاهرة الجديدة", sourceName: "اليوم السابع",
      publishedAt: "2026-12-21T09:00:00.000Z", createdAt: "2026-12-21T09:30:00.000Z",
    }];

    const rows = buildRecordRows(store);
    expect(rows.some((row) => row.collection === "newsBookmarks" && row.id === "newsmark-1")).toBe(true);

    const restored = applyRecordRows(createSeedState(), rows);
    expect(restored.newsBookmarks).toEqual(store.newsBookmarks);
  });

  it("omits development news rows until the feed state exists", () => {
    const store = createSeedState();
    store.developmentNews = undefined;
    expect(buildRecordRows(store).some((row) => row.collection === "developmentNews")).toBe(false);
    expect(applyRecordRows(createSeedState(), buildRecordRows(store)).developmentNews).toBeUndefined();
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
