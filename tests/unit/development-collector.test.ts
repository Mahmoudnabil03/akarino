import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { NewsFeedState } from "@/lib/development-news";

const memory = vi.hoisted(() => ({ store: { developmentNews: undefined as NewsFeedState | undefined } }));
vi.mock("@/server/db/repository", () => ({ transact: async (fn: (store: typeof memory.store) => unknown) => fn(memory.store) }));
import { collectDevelopmentNews, parseDevelopmentFeed } from "@/server/news/collector";

const date = new Date().toISOString();
const rss = `<rss><channel><item><title>Egypt launches housing project in New Cairo</title><link>https://example.com/a</link><pubDate>${date}</pubDate></item></channel></rss>`;
const googleNewsRss = `<rss><channel><item><title>مصر تستهدف إصدار قانون لتنظيم السوق العقارية - الشرق بلومبرغ</title><link>https://news.google.com/rss/articles/CBMi-example?oc=5</link><pubDate>${date}</pubDate><source url="https://asharqbusiness.com">الشرق بلومبرغ</source><description>&lt;a href="https://news.google.com/x"&gt;مصر تستهدف&lt;/a&gt;</description></item><item><title>بيان وزارة الإسكان - Facebook</title><link>https://news.google.com/rss/articles/junk</link><pubDate>${date}</pubDate><source url="https://www.facebook.com">Facebook</source></item></channel></rss>`;
describe("development collection", () => {
  beforeEach(() => { memory.store.developmentNews = undefined; });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
  it("reads dates and links from RSS and rejects missing dates during selection", () => {
    expect(parseDevelopmentFeed(rss, "daily", date)[0]).toMatchObject({ headline: "Egypt launches housing project in New Cairo", publishedAt: date });
    expect(() => parseDevelopmentFeed("<html>Unavailable</html>", "daily", date)).toThrow();
  });

  it("parses Google News sources, strips publisher suffixes and blocks social items", () => {
    const items = parseDevelopmentFeed(googleNewsRss, "googlenews", date);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      headline: "مصر تستهدف إصدار قانون لتنظيم السوق العقارية",
      sourceName: "الشرق بلومبرغ",
      snippet: undefined,
    });
  });

  it("persists without duplicates and keeps previous stories during an outage", async () => {
    vi.stubEnv("DEVELOPMENT_NEWS_FEEDS", JSON.stringify({ daily: "https://example.com/feed", amwal: "https://example.org/feed" }));
    const fetcher = vi.fn().mockResolvedValueOnce(new Response(rss)).mockResolvedValueOnce(new Response(rss));
    vi.stubGlobal("fetch", fetcher);
    const first = await collectDevelopmentNews();
    expect(first.articles).toHaveLength(1);
    fetcher.mockReset().mockImplementation(async (url: string) => {
      if (url.includes("example.com")) throw new Error("offline");
      return new Response(rss);
    });
    const second = await collectDevelopmentNews();
    expect(second.articles).toHaveLength(1);
    expect(second.failedPublishers).toEqual(["daily"]);
    expect(memory.store.developmentNews).toEqual(second);
  });

  it("collects from built-in defaults when no env is configured", async () => {
    vi.stubEnv("DEVELOPMENT_NEWS_FEEDS", "");
    const fetcher = vi.fn(async (url: string) => {
      if (url.includes("dailynewsegypt.com")) return new Response(rss);
      if (url.includes("news.google.com")) return new Response(googleNewsRss);
      throw new Error(`unexpected feed ${url}`);
    });
    vi.stubGlobal("fetch", fetcher);
    const result = await collectDevelopmentNews();
    // 1 Daily News Egypt feed + 4 Google News query feeds.
    expect(fetcher).toHaveBeenCalledTimes(5);
    expect(result.failedPublishers).toEqual([]);
    expect(result.lastSuccessfulAt).toBeTruthy();
    expect(result.articles).toHaveLength(2);
  });

  it("lets DEVELOPMENT_NEWS_FEEDS replace or disable default sources", async () => {
    vi.stubEnv("DEVELOPMENT_NEWS_FEEDS", JSON.stringify({ daily: "https://override.example/feed", googlenews: "" }));
    const fetcher = vi.fn(async (url: string) => {
      if (url !== "https://override.example/feed") throw new Error(`unexpected feed ${url}`);
      return new Response(rss);
    });
    vi.stubGlobal("fetch", fetcher);
    const result = await collectDevelopmentNews();
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(result.articles).toHaveLength(1);
    expect(result.failedPublishers).toEqual([]);
  });
});
