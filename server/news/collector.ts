import "server-only";
import { XMLParser } from "fast-xml-parser";
import { canonicalNewsUrl, cleanNewsSnippet, defaultNewsFeeds, isBlockedNewsSource, publishers, selectDevelopmentNews, stripSourceSuffix, type NewsCandidate, type NewsFeedState, type Publisher } from "@/lib/development-news";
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
  const candidates: NewsCandidate[] = [];
  for (const value of array(rss.item ?? atom.entry)) {
    const item = record(value);
    const link = array(item.link).map(value => typeof value === "string" ? value : string(record(value)["@_href"])).find(Boolean) || "";
    // Google News items carry the real newspaper in <source url="…">Name</source>.
    const source = record(item.source);
    const sourceName = string(item.source) || string(source["#text"]) || undefined;
    const sourceUrl = string(source["@_url"]) || undefined;
    if (isBlockedNewsSource(sourceUrl)) continue;
    const headline = stripSourceSuffix(string(item.title).replace(/<[^>]*>/g, "").trim(), sourceName).slice(0, 300);
    if (!headline || !link) continue;
    const date = string(item.pubDate || item.published || item.updated);
    // Google News descriptions only repeat the headline plus the publisher name,
    // so excerpts are collected from direct publisher feeds only.
    const snippet = publisher === "googlenews" ? undefined : cleanNewsSnippet(string(item.description));
    candidates.push({ publisher, headline, url: canonicalNewsUrl(link) || "", publishedAt: date || undefined, fetchedAt, sourceName, snippet });
  }
  return candidates;
}

type FeedEntry = [Publisher, string];

// DEVELOPMENT_NEWS_FEEDS maps source ids to one URL or an array of URLs and
// replaces that source's defaults. An empty value disables a source entirely.
// Sources absent from the env keep their built-in defaults, so collection works
// with zero configuration.
function configuredFeeds(): FeedEntry[] {
  const entries: FeedEntry[] = [];
  const seen = new Set<Publisher>();
  const push = (publisher: Publisher, value: unknown) => {
    const urls = (Array.isArray(value) ? value : [value])
      .map(item => string(item).trim())
      .filter(url => /^https:\/\//i.test(url));
    if (urls.length) entries.push(...urls.map(url => [publisher, url] as FeedEntry));
  };
  try {
    const value = JSON.parse(process.env.DEVELOPMENT_NEWS_FEEDS || "{}") as Record<string, unknown>;
    for (const [key, urls] of Object.entries(value)) {
      if (!Object.hasOwn(publishers, key)) continue;
      seen.add(key as Publisher);
      push(key as Publisher, urls);
    }
  } catch { /* malformed env: fall through to defaults */ }
  for (const [key, urls] of Object.entries(defaultNewsFeeds) as Array<[Publisher, string[] | undefined]>) {
    if (seen.has(key) || !urls?.length) continue;
    push(key, urls);
  }
  return entries;
}

export async function collectDevelopmentNews(): Promise<NewsFeedState> {
  const feeds = configuredFeeds();
  const attemptedAt = new Date().toISOString();
  const results = await Promise.all(feeds.map(async ([publisher, url]) => {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(15000), cache: "no-store" });
      if (!response.ok) throw new Error("Feed unavailable");
      const xml = await response.text();
      if (xml.length > 2_000_000) throw new Error("Feed too large");
      return { publisher, items: parseDevelopmentFeed(xml, publisher, attemptedAt), ok: true };
    } catch { return { publisher, items: [], ok: false }; }
  }));
  // A source counts as failed only when every one of its feeds failed; Google
  // News query feeds are independent, so one dead query should not blacklist the source.
  const outcome = new Map<Publisher, boolean>();
  for (const result of results) outcome.set(result.publisher, (outcome.get(result.publisher) ?? false) || result.ok);
  const failedPublishers = [...outcome.entries()].filter(([, ok]) => !ok).map(([publisher]) => publisher);
  const successful = results.filter(item => item.ok);
  return transact(store => {
    const previous = store.developmentNews;
    const cutoff = Date.now() - 30 * 86400000;
    const candidates = [...successful.flatMap(item => item.items), ...(previous?.articles || [])]
      .filter(item => Date.parse(item.publishedAt || "") >= cutoff && Date.parse(item.publishedAt || "") <= Date.now() + 86400000);
    const selected = selectDevelopmentNews(candidates);
    // Prefer a different source within the same day when dates are close; aggregated
    // items diversify by their real newspaper name, not by the Google News id.
    const sourceKey = (item: { sourceName?: string; publisher: string }) => item.sourceName || item.publisher;
    const articles: typeof selected = [];
    const remaining = [...selected];
    while (remaining.length && articles.length < 100) {
      const newest = Date.parse(remaining[0].publishedAt);
      const used = new Set(articles.slice(0, 5).map(sourceKey));
      const diverse = remaining.findIndex(item => newest - Date.parse(item.publishedAt) < 86400000 && !used.has(sourceKey(item)));
      articles.push(...remaining.splice(diverse >= 0 ? diverse : 0, 1));
    }
    const next = { articles, lastSuccessfulAt: successful.length ? attemptedAt : previous?.lastSuccessfulAt, lastAttemptAt: attemptedAt, failedPublishers };
    store.developmentNews = next;
    return next;
  });
}
