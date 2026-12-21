import "server-only";
import { XMLParser } from "fast-xml-parser";
import { canonicalNewsUrl, publishers, selectDevelopmentNews, type NewsCandidate, type NewsFeedState, type Publisher } from "@/lib/development-news";
import { transact } from "@/server/db/repository";

const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@_", processEntities: true });
const array = (value: unknown): unknown[] => value === undefined ? [] : Array.isArray(value) ? value : [value];
const record = (value: unknown): Record<string, unknown> => value && typeof value === "object" ? value as Record<string, unknown> : {};
const string = (value: unknown): string => typeof value === "string" ? value : typeof value === "number" ? String(value) : "";

export function parseDevelopmentFeed(xml: string, publisher: Publisher, fetchedAt: string): NewsCandidate[] {
  const root = record(parser.parse(xml));
  const rss = record(record(root.rss).channel);
  const atom = record(root.feed);
  if (!Object.keys(rss).length && !Object.keys(atom).length) throw new Error("Unrecognized feed");
  return array(rss.item ?? atom.entry).map(value => {
    const item = record(value);
    const link = array(item.link).map(value => typeof value === "string" ? value : string(record(value)["@_href"])).find(Boolean) || "";
    const headline = string(item.title).replace(/<[^>]*>/g, "").trim().slice(0, 300);
    const date = string(item.pubDate || item.published || item.updated);
    return { publisher, headline, url: canonicalNewsUrl(link) || "", publishedAt: date || undefined, fetchedAt };
  }).filter(item => item.headline && item.url);
}

function configuredFeeds(): Partial<Record<Publisher, string>> {
  try {
    const value = JSON.parse(process.env.DEVELOPMENT_NEWS_FEEDS || "{}") as Record<string, unknown>;
    return Object.fromEntries(Object.keys(publishers).filter(key => typeof value[key] === "string" && /^https:\/\//i.test(String(value[key]))).map(key => [key, value[key]]));
  } catch { return {}; }
}

export async function collectDevelopmentNews(): Promise<NewsFeedState> {
  const feeds = configuredFeeds();
  const attemptedAt = new Date().toISOString();
  const entries = Object.entries(feeds) as Array<[Publisher, string]>;
  const results = await Promise.all(entries.map(async ([publisher, url]) => {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(15000), cache: "no-store" });
      if (!response.ok) throw new Error("Feed unavailable");
      const xml = await response.text();
      if (xml.length > 2_000_000) throw new Error("Feed too large");
      return { publisher, items: parseDevelopmentFeed(xml, publisher, attemptedAt), ok: true };
    } catch { return { publisher, items: [], ok: false }; }
  }));
  const failedPublishers = results.filter(item => !item.ok).map(item => item.publisher);
  const successful = results.filter(item => item.ok);
  return transact(store => {
    const previous = store.developmentNews;
    const cutoff = Date.now() - 30 * 86400000;
    const candidates = [...successful.flatMap(item => item.items), ...(previous?.articles || [])]
      .filter(item => Date.parse(item.publishedAt || "") >= cutoff && Date.parse(item.publishedAt || "") <= Date.now() + 86400000);
    const selected = selectDevelopmentNews(candidates);
    // Prefer a different publisher within the same day when dates are close.
    const articles: typeof selected = [];
    const remaining = [...selected];
    while (remaining.length && articles.length < 100) {
      const newest = Date.parse(remaining[0].publishedAt);
      const used = new Set(articles.slice(0, 5).map(item => item.publisher));
      const diverse = remaining.findIndex(item => newest - Date.parse(item.publishedAt) < 86400000 && !used.has(item.publisher));
      articles.push(...remaining.splice(diverse >= 0 ? diverse : 0, 1));
    }
    const next = { articles, lastSuccessfulAt: successful.length ? attemptedAt : previous?.lastSuccessfulAt, lastAttemptAt: attemptedAt, failedPublishers };
    store.developmentNews = next;
    return next;
  });
}
