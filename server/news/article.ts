import "server-only";
import type { NewsArticleContent } from "@/lib/development-news";

const MIN_PARAGRAPH_LENGTH = 25;
const MAX_PARAGRAPHS = 80;
const MAX_TOTAL_CHARACTERS = 24_000;
const GOOGLE_NEWS_HOST = "news.google.com";
const ARTICLE_HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
  "Accept": "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "ar,en;q=0.8",
};

const namedEntities: Record<string, string> = {
  nbsp: " ", amp: "&", quot: "\"", apos: "'", lt: "<", gt: ">",
  hellip: "…", mdash: "—", ndash: "–", ldquo: "“", rdquo: "”", lsquo: "‘", rsquo: "’",
  laquo: "«", raquo: "»", copy: "©", reg: "®", trade: "™",
  bull: "•", middot: "·", deg: "°", times: "×", divide: "÷", euro: "€", pound: "£", yen: "¥",
  zwnj: "", zwj: "", shy: "", rlm: "", lrm: "", ensp: " ", emsp: " ", thinsp: " ",
};

function fromCodePoint(value: number): string {
  return Number.isFinite(value) && value > 0 && value <= 0x10ffff ? String.fromCodePoint(value) : "";
}

export function decodeHtmlEntities(value: string): string {
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]+);/gi, (match, entity: string) => {
    if (entity[0] === "#") {
      const hex = entity[1]?.toLowerCase() === "x";
      const code = Number.parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10);
      return fromCodePoint(code) || " ";
    }
    const decoded = namedEntities[entity.toLowerCase()];
    return decoded === undefined ? " " : decoded;
  });
}

function stripHtml(fragment: string): string {
  return decodeHtmlEntities(
    fragment
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<(script|style|noscript|iframe|svg|template)\b[\s\S]*?<\/\1>/gi, " ")
      .replace(/<(?:br|hr)\b[^>]*>/gi, " ")
      .replace(/<\/(?:p|div|li|h[1-6]|blockquote|tr)>/gi, " ")
      .replace(/<[^>]*>/g, " "),
  ).replace(/\s+/g, " ").trim();
}

// Lines such as "اقرأ أيضا", "Related", share prompts and copyright footers that live inside
// article bodies but are not part of the story itself.
const boilerplateParagraph = /^(?:share|tweet|advertisement|related|read more|also read|watch:|صور:|المصدر:|اقرأ|اقرا|شاهد:|موضوعات|قد يعجبك|أخبار ذات صلة|اقرأ المزيد|اقرأ أيضا|اقرأ أيضًا|اقرأ أيضاً|شاهد أيضا|شاهد أيضًا|تابعونا|اشترك في|التعليقات|اكتب تعليق|لمزيد|حقوق النشر|جميع الحقوق|print|email|comments?\b)/i;

function paragraphsFromFragment(fragment: string): string[] {
  const paragraphs: string[] = [];
  const seen = new Set<string>();
  for (const match of fragment.matchAll(/<p[\s>][\s\S]*?<\/p>/gi)) {
    const text = stripHtml(match[0]);
    if (text.length < MIN_PARAGRAPH_LENGTH || text.length > 8000) continue;
    if (boilerplateParagraph.test(text) || seen.has(text)) continue;
    seen.add(text);
    paragraphs.push(text);
  }
  return paragraphs;
}

function collectJsonLdArticleBodies(node: unknown, out: string[][]): void {
  if (!node) return;
  if (Array.isArray(node)) {
    node.forEach((item) => collectJsonLdArticleBodies(item, out));
    return;
  }
  if (typeof node !== "object") return;
  const body = (node as { articleBody?: unknown }).articleBody;
  if (typeof body === "string" && body.trim().length > 0) {
    const paragraphs = body
      .replace(/<\/?(?:p|div|li|blockquote|h[1-6])\b[^>]*>/gi, "\n")
      .replace(/<(?:br|hr)\b[^>]*>/gi, "\n")
      .split(/\n+/)
      .map((part) => stripHtml(part))
      .filter((part) => part.length >= MIN_PARAGRAPH_LENGTH && !boilerplateParagraph.test(part));
    if (paragraphs.length) out.push(paragraphs);
  }
  Object.values(node as Record<string, unknown>).forEach((value) => collectJsonLdArticleBodies(value, out));
}

// Extracts the readable article body from a publisher HTML page. Tries structured JSON-LD
// first, then <article> blocks and finally common article-content containers; picks the
// candidate with the most text so navigation, sidebars and related-story lists are ignored.
export function extractArticleParagraphs(html: string): string[] {
  if (!html) return [];
  const candidates: string[][] = [];

  for (const match of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try { collectJsonLdArticleBodies(JSON.parse(match[1].trim()), candidates); } catch { /* malformed JSON-LD is ignored */ }
  }
  for (const match of html.matchAll(/<article[\s>][\s\S]*?<\/article>/gi)) {
    candidates.push(paragraphsFromFragment(match[0]));
  }
  const containerPattern = /<(?:div|section|main|article)[^>]*\b(?:class|id|itemprop)\s*=\s*["'][^"']*\b(?:article-content|article-body|articlebody|entry-content|post-content|story-body|content-body|news-content|single-content|detail-content|topic-content|article-text|post-body|entry-body|article-details|story-content)\b[^"']*["'][^>]*>/gi;
  for (const match of html.matchAll(containerPattern)) {
    const start = (match.index ?? 0) + match[0].length;
    const tail = html.slice(start, start + 60_000);
    const stop = tail.search(/<(?:footer|aside)\b|class\s*=\s*["'][^"']*\b(?:share-article|article-social-share|related|related-posts|related-news|comments|comment-list|sidebar|popular-sections|tags)\b/i);
    candidates.push(paragraphsFromFragment(stop >= 0 ? tail.slice(0, stop) : tail.slice(0, 40_000)));
  }

  let best: string[] = [];
  let bestCharacters = 0;
  for (const candidate of candidates) {
    const characters = candidate.reduce((total, paragraph) => total + paragraph.length, 0);
    if (characters > bestCharacters) { best = candidate; bestCharacters = characters; }
  }
  const bounded: string[] = [];
  let total = 0;
  for (const paragraph of best) {
    if (bounded.length >= MAX_PARAGRAPHS || total + paragraph.length > MAX_TOTAL_CHARACTERS) break;
    bounded.push(paragraph);
    total += paragraph.length;
  }
  return bounded;
}

// Only public web pages are fetched server-side. Blocks localhost, private/link-local IPs
// and non-HTTP schemes so a saved bookmark can never turn the reader into an SSRF probe.
export function isSafeArticleUrl(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return false;
    if (url.username || url.password) return false;
    const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
    if (!host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal") || host.endsWith(".home.arpa")) return false;
    if (host === "::1" || host === "::" || host === "0.0.0.0" || host.startsWith("fe80:") || host.startsWith("fc") || host.startsWith("fd")) return false;
    if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) {
      const parts = host.split(".").map(Number);
      if (parts.some((part) => part > 255)) return false;
      const [a, b] = parts;
      return !(a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127));
    }
    return host.includes(".");
  } catch { return false; }
}

// Google News RSS links point at news.google.com/rss/articles/<opaque id>. The destination is
// resolved through the same batchexecute call the Google News web page makes.
export async function resolveGoogleNewsUrl(url: string, fetchImpl: typeof fetch = fetch): Promise<string | undefined> {
  const articleId = url.match(/\/articles\/([^/?#]+)/)?.[1];
  if (!articleId) return undefined;
  const page = await fetchImpl(`https://${GOOGLE_NEWS_HOST}/rss/articles/${encodeURIComponent(articleId)}`, {
    headers: ARTICLE_HEADERS, signal: AbortSignal.timeout(10_000),
  });
  if (!page.ok) return undefined;
  const html = await page.text();
  const signature = html.match(/data-n-a-sg="([^"]+)"/)?.[1];
  const timestamp = html.match(/data-n-a-ts="([^"]+)"/)?.[1];
  if (!signature || !timestamp) return undefined;
  const payload = JSON.stringify([
    "garturlreq",
    [["X", "X", ["X", "X"], null, null, 1, 1, "US:en", null, 1, null, null, null, null, null, 0, 1], "X", "X", 1, [1, 1, 1], 1, 1, null, 0, 0, null, 0],
    articleId, Number(timestamp), signature,
  ]);
  const response = await fetchImpl(`https://${GOOGLE_NEWS_HOST}/_/DotsSplashUi/data/batchexecute`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8", "User-Agent": ARTICLE_HEADERS["User-Agent"] },
    body: `f.req=${encodeURIComponent(JSON.stringify([[[ "Fbv4je", payload, null, "generic" ]]]))}`,
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) return undefined;
  const line = (await response.text()).split("\n").find((item) => item.includes("garturlres"));
  if (!line) return undefined;
  try {
    const outer = JSON.parse(line) as Array<Array<unknown>>;
    const inner = JSON.parse(String(outer[0]?.[2] ?? "")) as unknown[];
    return inner[0] === "garturlres" && typeof inner[1] === "string" ? inner[1] : undefined;
  } catch { return undefined; }
}

// Follows up to five redirects manually so every hop is checked against isSafeArticleUrl.
async function safeFetch(url: string, fetchImpl: typeof fetch): Promise<Response | null> {
  let current = url;
  for (let hop = 0; hop < 5; hop += 1) {
    if (!isSafeArticleUrl(current)) return null;
    const response = await fetchImpl(current, { redirect: "manual", headers: ARTICLE_HEADERS, signal: AbortSignal.timeout(10_000) });
    if (response.status < 300 || response.status >= 400) return response;
    const location = response.headers.get("location");
    if (!location) return response;
    current = new URL(location, current).toString();
  }
  return null;
}

export async function fetchNewsArticleContent(url: string, fetchImpl: typeof fetch = fetch): Promise<NewsArticleContent> {
  const fetchedAt = new Date().toISOString();
  if (!isSafeArticleUrl(url)) return { url, paragraphs: [], fetchedAt, state: "unavailable", reason: "unsupported" };

  let resolvedUrl = url;
  try {
    if (new URL(url).hostname.toLowerCase() === GOOGLE_NEWS_HOST) {
      const destination = await resolveGoogleNewsUrl(url, fetchImpl);
      if (!destination || !isSafeArticleUrl(destination)) {
        return { url, paragraphs: [], fetchedAt, state: "unavailable", reason: "network" };
      }
      resolvedUrl = destination;
    }
    const response = await safeFetch(resolvedUrl, fetchImpl);
    if (!response) return { url, resolvedUrl, paragraphs: [], fetchedAt, state: "unavailable", reason: "network" };
    if (!response.ok) return { url, resolvedUrl, paragraphs: [], fetchedAt, state: "unavailable", reason: "blocked" };
    const contentType = response.headers.get("content-type") || "";
    if (contentType && !/text\/html|application\/xhtml/i.test(contentType)) {
      return { url, resolvedUrl, paragraphs: [], fetchedAt, state: "unavailable", reason: "unsupported" };
    }
    const html = (await response.text()).slice(0, 1_500_000);
    const paragraphs = extractArticleParagraphs(html);
    const characters = paragraphs.reduce((total, paragraph) => total + paragraph.length, 0);
    return {
      url, resolvedUrl, paragraphs, fetchedAt,
      state: paragraphs.length ? (characters >= 600 ? "full" : "partial") : "unavailable",
      reason: paragraphs.length ? undefined : "empty",
    };
  } catch {
    return { url, resolvedUrl, paragraphs: [], fetchedAt, state: "unavailable", reason: "network" };
  }
}

type CacheEntry = { content: NewsArticleContent; expiresAt: number };
const CACHE_TTL_SUCCESS = 30 * 60_000;
const CACHE_TTL_FAILURE = 5 * 60_000;
const MAX_CACHE_ENTRIES = 120;
const cache = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<NewsArticleContent>>();

// Reader fetches are cached per Worker isolate in memory only: article bodies are never
// written to D1, and a cold isolate simply re-fetches the page on demand.
export async function getNewsArticleContent(url: string): Promise<NewsArticleContent> {
  const cached = cache.get(url);
  if (cached && cached.expiresAt > Date.now()) return cached.content;
  const pending = inflight.get(url);
  if (pending) return pending;
  const request = fetchNewsArticleContent(url).then((content) => {
    cache.delete(url);
    cache.set(url, { content, expiresAt: Date.now() + (content.state === "unavailable" ? CACHE_TTL_FAILURE : CACHE_TTL_SUCCESS) });
    while (cache.size > MAX_CACHE_ENTRIES) {
      const oldest = cache.keys().next().value;
      if (oldest === undefined) break;
      cache.delete(oldest);
    }
    return content;
  }).finally(() => inflight.delete(url));
  inflight.set(url, request);
  return request;
}
