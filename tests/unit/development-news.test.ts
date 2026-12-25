import { describe, expect, it } from "vitest";
import { cleanNewsSnippet, deriveNewsTrends, detectDevelopers, extractLocation, isBlockedNewsSource, selectDevelopmentNews, stripSourceSuffix, type DevelopmentNews } from "@/lib/development-news";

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

  it("classifies offers and price stories as market news", () => {
    const [item] = selectDevelopmentNews([
      article("Egypt's leading developers offer zero-down-payment deals, discounts of up to 50%", "https://example.com/offers", "2026-12-20"),
    ]);
    expect(item.topic).toBe("market");
  });

  it("keeps Gulf partnerships that name an Egyptian city and drops Gulf-only stories", () => {
    const result = selectDevelopmentNews([
      article("Social Brix, Saudi Wathba Alzamil partner on 42-feddan East Cairo project", "https://example.com/partner", "2026-12-20"),
      article("Saudi developers launch gigacity near Riyadh", "https://example.com/riyadh", "2026-12-20"),
    ]);
    expect(result).toHaveLength(1);
    expect(result[0].url).toBe("https://example.com/partner");
  });

  it("accepts construction-contract stories and tags developers and locations", () => {
    const [item] = selectDevelopmentNews([
      article("Qatari Diar, Hassan Allam Construction sign EGP 16.04bn contracts for CityGate in New Cairo", "https://example.com/citygate", "2026-12-20"),
    ]);
    expect(item.location).toMatchObject({ en: "New Cairo" });
    expect(item.developers).toEqual(expect.arrayContaining(["qatari-diar", "hassan-allam"]));
  });

  it("accepts developer-only headlines without explicit Egypt keywords", () => {
    const [item] = selectDevelopmentNews([
      article("ARDIC Developments to deliver 800 units at Zizinia El Mostakbal by end-2026", "https://example.com/ardic", "2026-12-20"),
    ]);
    expect(item.topic).toBe("delivery");
    expect(item.developers).toEqual(["ardic"]);
  });

  it("does not tag the Nasr City district as the Madinet Masr developer", () => {
    expect(detectDevelopers("شقة للبيع في مدينة نصر")).toHaveLength(0);
    expect(detectDevelopers("مدينة نصر للتطوير العقاري تطلق مشروعًا جديدًا")).toEqual(["madinet-masr"]);
  });
});

describe("news parsing helpers", () => {
  it("strips the Google News publisher suffix only when it matches", () => {
    expect(stripSourceSuffix("قانون جديد لتنظيم السوق - اليوم السابع", "اليوم السابع")).toBe("قانون جديد لتنظيم السوق");
    expect(stripSourceSuffix("Analysis - prices rise", undefined)).toBe("Analysis - prices rise");
  });

  it("blocks social and video sources", () => {
    expect(isBlockedNewsSource("https://www.facebook.com")).toBe(true);
    expect(isBlockedNewsSource("https://m.facebook.com/page")).toBe(true);
    expect(isBlockedNewsSource("https://www.youtube.com")).toBe(true);
    expect(isBlockedNewsSource("https://www.youm7.com")).toBe(false);
    expect(isBlockedNewsSource(undefined)).toBe(false);
  });

  it("cleans WordPress excerpts and drops boilerplate-only descriptions", () => {
    expect(cleanNewsSnippet("<p>Park St. Developments is adding serviced offices to its New Cairo project as part of the phase changes.[&#8230;]</p><p>The post <a href=\"x\">Park St.</a> first appeared on <a href=\"y\">Dailynewsegypt</a>.</p>"))
      .toContain("adding serviced offices");
    expect(cleanNewsSnippet("<p>The post <a href=\"x\">Some title</a> appeared first on <a href=\"y\">INVEST-GATE</a>.</p>")).toBeUndefined();
  });

  it("extracts locations most-specific-first", () => {
    expect(extractLocation("مشروع جديد في القاهرة الجديدة")?.en).toBe("New Cairo");
    expect(extractLocation("تسليم وحدات في الساحل الشمالي")?.en).toBe("the North Coast");
    expect(extractLocation("news with no place")?.en).toBeUndefined();
  });
});

describe("news trends", () => {
  const make = (topic: DevelopmentNews["topic"], locationEn: string | undefined, daysAgo: number): DevelopmentNews => ({
    publisher: "daily", headline: `headline ${topic} ${daysAgo}`, url: `https://example.com/${topic}-${daysAgo}`,
    publishedAt: new Date(Date.now() - daysAgo * 86400000).toISOString(), fetchedAt: new Date().toISOString(),
    topic, summary: { ar: "", en: "" },
    ...(locationEn ? { location: { ar: locationEn, en: locationEn } } : {}),
  });

  it("counts locations and topics inside the 7-day window only", () => {
    const trends = deriveNewsTrends([
      make("launch", "New Cairo", 1),
      make("launch", "New Cairo", 2),
      make("delivery", "Giza", 3),
      make("policy", undefined, 30),
    ], Date.now());
    expect(trends.total).toBe(3);
    expect(trends.locations[0]).toMatchObject({ en: "New Cairo", count: 2 });
    expect(trends.topics[0]).toMatchObject({ topic: "launch", count: 2 });
  });
});
