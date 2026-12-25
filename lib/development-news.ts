export type Publisher = "daily" | "investgate" | "gazette" | "mubasher" | "amwal" | "googlenews";
export type NewsTopic = "launch" | "construction" | "delivery" | "policy" | "market" | "development";

export interface NewsLocation { ar: string; en: string }

export interface NewsCandidate {
  publisher: string;
  headline: string;
  url: string;
  publishedAt?: string;
  fetchedAt: string;
  // Aggregated items (Google News) carry the real newspaper name and, for direct
  // feeds, a short cleaned excerpt. Neither is ever a full article body.
  sourceName?: string;
  snippet?: string;
}

export interface DevelopmentNews extends NewsCandidate {
  publisher: Publisher;
  publishedAt: string;
  topic: NewsTopic;
  summary: { ar: string; en: string };
  location?: NewsLocation;
  developers?: string[];
}

export interface NewsFeedState {
  articles: DevelopmentNews[];
  lastSuccessfulAt?: string;
  lastAttemptAt?: string;
  failedPublishers: Publisher[];
}

export interface NewsArticleContent {
  url: string;
  // Final destination when the stored link is a Google News redirect.
  resolvedUrl?: string;
  paragraphs: string[];
  fetchedAt: string;
  state: "full" | "partial" | "unavailable";
  reason?: "blocked" | "empty" | "network" | "unsupported";
}

// Everything the in-app reader needs; populated from the live feed or from a saved
// bookmark snapshot when the article has aged out of the feed window.
export interface NewsArticleSnapshot {
  url: string;
  headline: string;
  sourceName?: string;
  publishedAt?: string;
  topic?: NewsTopic;
  snippet?: string;
  summary?: { ar: string; en: string };
  location?: NewsLocation;
  developers?: string[];
}

export const newsTopicLabels: Record<NewsTopic, { ar: string; en: string }> = {
  launch: { ar: "إطلاق", en: "Launch" },
  construction: { ar: "إنشاء", en: "Construction" },
  delivery: { ar: "تسليم", en: "Delivery" },
  policy: { ar: "سياسة", en: "Policy" },
  market: { ar: "سوق", en: "Market" },
  development: { ar: "تطور", en: "Development" },
};

export const newsTopicTones: Record<NewsTopic, "blue" | "green" | "amber" | "red" | "neutral"> = {
  launch: "blue", delivery: "green", construction: "neutral", policy: "red", market: "amber", development: "neutral",
};

// Stable route id derived from the canonical article URL. Pure JS so server pages and
// client cards compute the same id without storing anything extra.
export function newsArticleId(url: string): string {
  let first = 0x811c9dc5;
  let second = 0x9e3779b9;
  for (let index = 0; index < url.length; index += 1) {
    const code = url.charCodeAt(index);
    first = Math.imul(first ^ code, 0x01000193) >>> 0;
    second = Math.imul(second ^ code, 0x85ebca6b) >>> 0;
  }
  return `${first.toString(36)}${second.toString(36)}`;
}

export function newsArticleHref(url: string): string {
  return `/news/${newsArticleId(url)}`;
}

export const publishers: Record<Publisher, string> = {
  daily: "Daily News Egypt", investgate: "Invest-Gate", gazette: "Egyptian Gazette",
  mubasher: "Mubasher Egypt", amwal: "Amwal Al Ghad",
  googlenews: "أخبار العقار المصرية",
};

// Default sources verified live on 2026-12-25: the Daily News Egypt real-estate
// category feed and these Google News queries all returned fresh Egyptian
// real-estate coverage. Invest-Gate (stale since Jun 2026) and Egyptian Gazette
// (general news, near-zero real-estate signal) were dropped from the defaults;
// every id here remains overridable through DEVELOPMENT_NEWS_FEEDS.
// Only headlines, links, dates and short excerpts are stored — never article
// bodies or images. Google News feed terms allow non-commercial rendering; see
// docs/PRODUCT_FEATURES.md for the rights notes per source.
const googleNewsSearch = (query: string) => `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=ar&gl=EG&ceid=EG:ar`;

export const defaultNewsFeeds: Partial<Record<Publisher, string[]>> = {
  daily: ["https://dailynewsegypt.com/category/business/real-estate-a-construction-/feed/"],
  googlenews: [
    googleNewsSearch("العقار مصر مشاريع"),
    googleNewsSearch("مصر إطلاق أو طرح مشروع عقاري"),
    googleNewsSearch("مصر تسليم وحدات عقارية"),
    googleNewsSearch("قانون تطوير العقارات مصر"),
  ],
};

// Social platforms and video hosts surface as Google News "sources" for press
// releases and clips; they are never useful market news for agents.
const blockedSourceHosts = ["facebook.com", "youtube.com", "instagram.com", "x.com", "twitter.com", "tiktok.com", "linkedin.com"];

export function isBlockedNewsSource(sourceUrl: string | undefined): boolean {
  if (!sourceUrl) return false;
  try {
    const host = new URL(sourceUrl).hostname.replace(/^www\./i, "").toLowerCase();
    return blockedSourceHosts.some((item) => host === item || host.endsWith(`.${item}`));
  } catch { return false; }
}

export function canonicalNewsUrl(value: string): string | undefined {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return undefined;
    url.hash = "";
    for (const key of [...url.searchParams.keys()]) if (/^(utm_|fbclid$|gclid$)/i.test(key)) url.searchParams.delete(key);
    return url.toString();
  } catch { return undefined; }
}

// Google News titles end with " - {publisher}"; the suffix is redundant once the
// publisher is displayed separately, and it hurts dedupe similarity.
export function stripSourceSuffix(headline: string, sourceName: string | undefined): string {
  if (!sourceName) return headline;
  for (const separator of [" - ", " – ", " | "]) {
    const suffix = `${separator}${sourceName}`;
    if (headline.endsWith(suffix)) return headline.slice(0, -suffix.length).trim();
  }
  return headline;
}

// WordPress feeds wrap the excerpt in "The post … first appeared on …" boilerplate
// and truncate with "[…]"; both are stripped so cards show the real excerpt only.
export function cleanNewsSnippet(value: string | undefined, limit = 280): string | undefined {
  if (!value) return undefined;
  const text = value
    .replace(/<[^>]*>/g, " ")
    .replace(/&#8230;|&hellip;/gi, "…")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, "\"")
    .replace(/&#0?39;|&apos;|&lsquo;|&rsquo;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#\d+;|&[a-z]+;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!text) return undefined;
  let body = text;
  // WordPress boilerplate can start at index 0 ("The post X appeared first on …"),
  // which must cut the whole string rather than keep the junk.
  const boilerplate = body.search(/\b(?:the post|first appeared on|appeared first on)\b/i);
  if (boilerplate >= 0) body = body.slice(0, boilerplate);
  body = body.replace(/(?:\s*(?:\[[^\]]{0,4}\]|…|\.{3}))+\s*$/, "").trim();
  // Excerpts shorter than a sentence are navigation noise, not context.
  if (body.length < 40) return undefined;
  return body.length > limit ? `${body.slice(0, limit - 1).trimEnd()}…` : body;
}

const topicRules: Array<[NewsTopic, RegExp]> = [
  ["delivery", /deliver|hand.?over|تسليم/i],
  ["construction", /construction|building work|completion|إنشاء|انشاء|تنفيذ|أعمال البناء/i],
  ["policy", /policy|regulation|law\b|housing ministry|قانون|وزارة الإسكان|قرارات/i],
  ["launch", /launch|unveil|إطلاق|اطلاق|يطرح|طرح مشروع/i],
  // Market moves — offers, prices, instalments, deals — checked after the concrete
  // event topics so "deliveries with discount offers" stays a delivery story.
  ["market", /offer|discount|down.?payment|instalment|installment|price|pricing|growth|deal|نمو|عروض|خصم|خصومات|تقسيط|مقدم|أسعار|اسعار|تسعير|سوق|صفقات/i],
];
const summaries: Record<NewsTopic, { ar: string; en: string }> = {
  delivery: { ar: "تتناول الأخبار تسليم وحدات ضمن مشروع تطوير عقاري مصري.", en: "The report covers unit deliveries in an Egyptian development." },
  construction: { ar: "تتناول الأخبار تقدم أعمال الإنشاء في مشروع عقاري بمصر.", en: "The report covers construction progress on an Egyptian development." },
  policy: { ar: "تتناول الأخبار سياسة تؤثر على التطوير العقاري في مصر.", en: "The report covers policy affecting real estate development in Egypt." },
  launch: { ar: "تتناول الأخبار إطلاق مشروع تطوير عقاري في مصر.", en: "The report covers the launch of an Egyptian real estate development." },
  market: { ar: "تتناول الأخبار عروضًا واتجاهات في سوق العقارات المصري.", en: "The report covers offers and market trends in Egyptian real estate." },
  development: { ar: "تتناول الأخبار تطورات مشروع عقاري في مصر.", en: "The report covers an Egyptian real estate development." },
};

// Ordered most-specific first: "القاهرة الجديدة" must win over "القاهرة".
const locations: Array<{ match: RegExp; ar: string; en: string }> = [
  { match: /new cairo|القاهرة الجديدة/i, ar: "القاهرة الجديدة", en: "New Cairo" },
  { match: /administrative capital|العاصمة الإدارية/i, ar: "العاصمة الإدارية", en: "the New Administrative Capital" },
  { match: /sheikh zayed|الشيخ زايد/i, ar: "الشيخ زايد", en: "Sheikh Zayed" },
  // Bare "الساحل" is how Egyptian news refers to the North Coast.
  { match: /north coast|الساحل/i, ar: "الساحل الشمالي", en: "the North Coast" },
  { match: /fifth settlement|التجمع الخامس/i, ar: "التجمع الخامس", en: "the Fifth Settlement" },
  { match: /heliopolis|هليوبوليس/i, ar: "هليوبوليس", en: "Heliopolis" },
  { match: /6\s*أكتوبر|6th of october|october city/i, ar: "6 أكتوبر", en: "6th of October" },
  { match: /el alamein|العلمين/i, ar: "العلمين", en: "El Alamein" },
  { match: /sohkna|sokhna|سخا/i, ar: "سخا", en: "Sokhna" },
  { match: /hurghada|الغردقة/i, ar: "الغردقة", en: "Hurghada" },
  { match: /cairo|القاهرة/i, ar: "القاهرة", en: "Cairo" },
  { match: /giza|الجيزة/i, ar: "الجيزة", en: "Giza" },
];

export function extractLocation(text: string): NewsLocation | undefined {
  const found = locations.find((item) => item.match.test(text));
  return found ? { ar: found.ar, en: found.en } : undefined;
}

// Curated AR/EN name variants for the developers most active in Egyptian market
// news. Ids are stable filter keys; labels are display-only. The list is
// deliberately small — a false developer tag is worse than a missed one.
export interface DeveloperEntry { id: string; ar: string; en: string; patterns: RegExp[] }

export const developerRegistry: DeveloperEntry[] = [
  { id: "tmg", ar: "طلعت مصطفى", en: "TMG", patterns: [/talaat moustafa/i, /\btmg\b/i, /طلعت مصطفى|طلات مصطفى/] },
  { id: "sodic", ar: "سوديك", en: "SODIC", patterns: [/\bsodic\b/i, /سوديك/] },
  { id: "hassan-allam", ar: "حسن علم", en: "Hassan Allam", patterns: [/hassan allam/i, /حسن علم/] },
  { id: "madinet-masr", ar: "مدينة نصر للتطوير", en: "Madinet Masr", patterns: [/madinet masr/i, /مدينة نصر للتطوير/] },
  { id: "palm-hills", ar: "بالم هيلز", en: "Palm Hills", patterns: [/palm hills/i, /بالم هيلز/] },
  { id: "tatweer-misr", ar: "تطوير مصر", en: "Tatweer Misr", patterns: [/tatweer misr/i, /تطوير مصر/] },
  { id: "mountain-view", ar: "ماونتن فيو", en: "Mountain View", patterns: [/mountain view/i, /ماونتن فيو/] },
  { id: "edpg", ar: "EDPG", en: "EDPG", patterns: [/\bEDPG\b/i] },
  { id: "orascom", ar: "أوراسكوم", en: "Orascom", patterns: [/orascom/i, /أوراسكوم|اوراسكوم/] },
  { id: "city-edge", ar: "سيتي إيدج", en: "City Edge", patterns: [/city edge/i, /سيتي إدج|سيتي ايدج|سيتي إيدج/] },
  // .{0,3} tolerates quotation marks/spatial separators: «"الديار" القطرية».
  { id: "qatari-diar", ar: "الديار القطرية", en: "Qatari Diar", patterns: [/qatari diar/i, /ديار.{0,3}القطرية/] },
  { id: "ardic", ar: "ARDIC", en: "ARDIC", patterns: [/\bARDIC\b/i] },
  { id: "park-st", ar: "بارك ستريت", en: "Park St. Developments", patterns: [/\bpark st\.?\b/i, /بارك ستريت/] },
  { id: "social-brix", ar: "سوشيال بريكس", en: "Social Brix", patterns: [/social brix/i, /سوشيال بريكس/] },
];

export function detectDevelopers(text: string): string[] {
  return developerRegistry.filter((entry) => entry.patterns.some((pattern) => pattern.test(text))).map((entry) => entry.id);
}

function summarize(title: string, topic: NewsTopic): { ar: string; en: string } {
  const location = extractLocation(title);
  if (!location || topic === "policy") return summaries[topic];
  const type = /mixed.use|متعدد الاستخدامات/i.test(title) ? { ar: "متعدد الاستخدامات", en: "mixed-use" }
    : /commercial|تجاري/i.test(title) ? { ar: "تجاري", en: "commercial" }
    : /housing|residential|إسكان|سكني/i.test(title) ? { ar: "سكني", en: "residential" }
    : { ar: "عقاري", en: "real estate" };
  const action = {
    launch: { ar: "إطلاق", en: "launch of" },
    construction: { ar: "تقدم أعمال تنفيذ", en: "construction progress on" },
    delivery: { ar: "تسليم وحدات ضمن", en: "unit deliveries in" },
    development: { ar: "تطورات", en: "developments concerning" },
    market: { ar: "حركة السوق في", en: "market activity in" },
    policy: { ar: "", en: "" },
  }[topic];
  return { ar: `يتناول التقرير ${action.ar} مشروع ${type.ar} في ${location.ar}.`, en: `The report covers the ${action.en} a ${type.en} project in ${location.en}.` };
}

function normalizedHeadline(value: string): Set<string> {
  return new Set(value.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(word => word.length > 2));
}
function similar(a: string, b: string): boolean {
  const x = normalizedHeadline(a), y = normalizedHeadline(b);
  const shared = [...x].filter(word => y.has(word)).length;
  return x.size > 0 && y.size > 0 && shared / Math.max(x.size, y.size) >= 0.8;
}

// Strong Egypt signals beyond the country name: the Egyptian adjective, currency,
// land measure, the cities/regions agents actually trade in, and state actors whose
// real-estate decisions are always domestic news.
const egyptSignal = /egypt|مصر|مصري|مصرى|egp|جنيه|فدان|feddan|السيسي|sisi|القاهرة|الجيزة|الإسكندرية|اسكندرية|alexandria|الساحل|north coast|العاصمة الإدارية|administrative capital|الشيخ زايد|sheikh zayed|القاهرة الجديدة|new cairo|التجمع الخامس|هليوبوليس|heliopolis|العلمين|el alamein|سخا|sohkna|sokhna|الغردقة|hurghada|6\s*أكتوبر|6th of october/i;
// Construction contracts, compounds and build works are real-estate news even when
// the headline never says "real estate" (e.g. contractor signing stories).
const realEstateSignal = /housing|real estate|develop|residential|commercial project|property project|construction|contract|compound|عقار|عقاري|عقارية|إسكان|اسكان|مشروع|مشاريع|مشروعات|تطوير|وحدات|مطور|كمبوند|كمباوند|تشييد|عقود|إنشاء|انشاء|مقاول/i;
// Classifieds and ads. "إعلان" (announcement) is deliberately NOT excluded: Egyptian
// news headlines use it for official announcements, and listings always say للبيع/للإيجار.
const listingAdSignal = /for sale|for rent|للبيع|للإيجار|للايجار|advertis|ads\b/i;
const gulfSignal = /dubai|riyadh|saudi|qatar|kuwait|bahrain|دبي|الرياض|السعودية|قطر|الكويت|البحرين/i;
// An Egyptian city named in the headline means a Gulf mention is context (a Saudi
// developer entering the Egyptian market), not a Gulf-market story.
const egyptCitySignal = /new cairo|القاهرة الجديدة|administrative capital|العاصمة الإدارية|sheikh zayed|الشيخ زايد|north coast|الساحل الشمالي|cairo|القاهرة|giza|الجيزة|alexandria|الإسكندرية|هليوبوليس|heliopolis|العلمين|الغردقة|سخا|6th of october|october/i;

export function selectDevelopmentNews(items: NewsCandidate[]): DevelopmentNews[] {
  const selected: DevelopmentNews[] = [];
  const urls = new Set<string>();
  for (const item of [...items].sort((a, b) => (Date.parse(b.publishedAt || "") || 0) - (Date.parse(a.publishedAt || "") || 0))) {
    const title = item.headline;
    const url = canonicalNewsUrl(item.url);
    const date = Date.parse(item.publishedAt || "");
    if (!url || !Number.isFinite(date) || !Object.hasOwn(publishers, item.publisher)) continue;
    // Registry developers are Egypt-active entities: a headline naming one is
    // domestic real-estate news even without an explicit Egypt/RE keyword.
    const titleDevelopers = detectDevelopers(title);
    if (!egyptSignal.test(title) && !titleDevelopers.length) continue;
    if (!realEstateSignal.test(title) && !titleDevelopers.length) continue;
    if (listingAdSignal.test(title)) continue;
    if (gulfSignal.test(title) && !egyptCitySignal.test(title)) continue;
    if (urls.has(url) || selected.some(existing => similar(existing.headline, title))) continue;
    const topic = topicRules.find(([, pattern]) => pattern.test(title))?.[0] || "development";
    urls.add(url);
    selected.push({
      ...item, publisher: item.publisher as Publisher, url, publishedAt: new Date(date).toISOString(), topic,
      summary: summarize(title, topic), location: extractLocation(title), developers: detectDevelopers(`${title} ${item.snippet ?? ""}`),
    });
  }
  return selected;
}

export interface NewsTrends {
  windowDays: number;
  total: number;
  locations: Array<NewsLocation & { count: number }>;
  topics: Array<{ topic: NewsTopic; count: number }>;
}

// Deterministic "what's moving this week" counts over the recent article window.
// No AI and no new storage — derived from the stored articles on every render.
export function deriveNewsTrends(articles: DevelopmentNews[], now: number, windowDays = 7): NewsTrends {
  const cutoff = now - windowDays * 86400000;
  const recent = articles.filter((item) => {
    const time = Date.parse(item.publishedAt);
    return Number.isFinite(time) && time >= cutoff && time <= now + 86400000;
  });
  const locationCounts = new Map<string, NewsLocation & { count: number }>();
  const topicCounts = new Map<NewsTopic, number>();
  for (const item of recent) {
    if (item.location) {
      const key = item.location.en;
      const entry = locationCounts.get(key);
      if (entry) entry.count += 1;
      else locationCounts.set(key, { ...item.location, count: 1 });
    }
    topicCounts.set(item.topic, (topicCounts.get(item.topic) ?? 0) + 1);
  }
  return {
    windowDays,
    total: recent.length,
    locations: [...locationCounts.values()].sort((a, b) => b.count - a.count).slice(0, 4),
    topics: [...topicCounts.entries()].map(([topic, count]) => ({ topic, count })).sort((a, b) => b.count - a.count),
  };
}
