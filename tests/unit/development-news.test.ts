import { describe, expect, it } from "vitest";
import { selectDevelopmentNews } from "@/lib/development-news";

const article = (headline: string, url: string, publishedAt?: string) => ({ publisher: "daily", headline, url, publishedAt, fetchedAt: "2026-12-21T12:00:00Z" });
describe("development news selection", () => {
  it("filters unrelated, overseas, listing and undated stories", () => {
    expect(selectDevelopmentNews([
      article("Egypt launches housing project in New Cairo", "https://example.com/a", "2026-12-20"),
      article("Dubai launches housing project", "https://example.com/b", "2026-12-20"),
      article("Apartment for sale in Cairo", "https://example.com/c", "2026-12-20"),
      article("Egypt housing project launches", "https://example.com/d"),
      article("Egypt bank profits rise", "https://example.com/e", "2026-12-20"),
    ])).toHaveLength(1);
  });
  it("deduplicates canonical links and similar headlines", () => {
    const result = selectDevelopmentNews([
      article("مصر تطلق مشروع إسكان جديد في القاهرة", "https://example.com/a?utm_source=x", "2026-12-20"),
      article("مصر تطلق مشروع إسكان جديد في القاهرة", "https://example.com/a", "2026-12-20"),
      article("مصر تطلق مشروع إسكان جديد في القاهرة", "https://example.com/b", "2026-12-20"),
    ]);
    expect(result).toHaveLength(1);
    expect(result[0].url).toBe("https://example.com/a");
  });
});
