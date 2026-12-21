export type Publisher = "daily" | "investgate" | "gazette" | "mubasher" | "amwal";
export type NewsTopic = "launch" | "construction" | "delivery" | "policy" | "development";
export interface NewsCandidate {
  publisher: string;
  headline: string;
  url: string;
  publishedAt?: string;
  fetchedAt: string;
}
export interface DevelopmentNews extends NewsCandidate {
  publisher: Publisher;
  publishedAt: string;
  topic: NewsTopic;
  summary: { ar: string; en: string };
}
export interface NewsFeedState {
  articles: DevelopmentNews[];
  lastSuccessfulAt?: string;
  lastAttemptAt?: string;
  failedPublishers: Publisher[];
}

export const publishers: Record<Publisher, string> = {
  daily: "Daily News Egypt", investgate: "Invest-Gate", gazette: "Egyptian Gazette",
  mubasher: "Mubasher Egypt", amwal: "Amwal Al Ghad",
};

export function canonicalNewsUrl(value: string): string | undefined {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return undefined;
    url.hash = "";
    for (const key of [...url.searchParams.keys()]) if (/^(utm_|fbclid$|gclid$)/i.test(key)) url.searchParams.delete(key);
    return url.toString();
  } catch { return undefined; }
}

const topicRules: Array<[NewsTopic, RegExp]> = [
  ["delivery", /deliver|hand.?over|تسليم/i],
  ["construction", /construction|building work|completion|إنشاء|انشاء|تنفيذ|أعمال البناء/i],
  ["policy", /policy|regulation|law\b|housing ministry|قانون|وزارة الإسكان|قرارات/i],
  ["launch", /launch|unveil|إطلاق|اطلاق|يطرح|طرح مشروع/i],
];
const summaries: Record<NewsTopic, { ar: string; en: string }> = {
  delivery: { ar: "تتناول الأخبار تسليم وحدات ضمن مشروع تطوير عقاري مصري.", en: "The report covers unit deliveries in an Egyptian development." },
  construction: { ar: "تتناول الأخبار تقدم أعمال الإنشاء في مشروع عقاري بمصر.", en: "The report covers construction progress on an Egyptian development." },
  policy: { ar: "تتناول الأخبار سياسة تؤثر على التطوير العقاري في مصر.", en: "The report covers policy affecting real estate development in Egypt." },
  launch: { ar: "تتناول الأخبار إطلاق مشروع تطوير عقاري في مصر.", en: "The report covers the launch of an Egyptian real estate development." },
  development: { ar: "تتناول الأخبار تطورات مشروع عقاري في مصر.", en: "The report covers an Egyptian real estate development." },
};

const locations = [
  { match: /new cairo|القاهرة الجديدة/i, ar: "القاهرة الجديدة", en: "New Cairo" },
  { match: /administrative capital|العاصمة الإدارية/i, ar: "العاصمة الإدارية", en: "the New Administrative Capital" },
  { match: /sheikh zayed|الشيخ زايد/i, ar: "الشيخ زايد", en: "Sheikh Zayed" },
  { match: /north coast|الساحل الشمالي/i, ar: "الساحل الشمالي", en: "the North Coast" },
  { match: /cairo|القاهرة/i, ar: "القاهرة", en: "Cairo" },
  { match: /giza|الجيزة/i, ar: "الجيزة", en: "Giza" },
];

function summarize(title: string, topic: NewsTopic): { ar: string; en: string } {
  const location = locations.find(item => item.match.test(title));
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
export function selectDevelopmentNews(items: NewsCandidate[]): DevelopmentNews[] {
  const selected: DevelopmentNews[] = [];
  const urls = new Set<string>();
  for (const item of [...items].sort((a, b) => (Date.parse(b.publishedAt || "") || 0) - (Date.parse(a.publishedAt || "") || 0))) {
    const title = item.headline;
    const url = canonicalNewsUrl(item.url);
    const date = Date.parse(item.publishedAt || "");
    if (!url || !Number.isFinite(date) || !Object.hasOwn(publishers, item.publisher)) continue;
    if (!/egypt|cairo|giza|north coast|مصر|القاهرة|الجيزة|الساحل الشمالي|العاصمة الإدارية/i.test(title)) continue;
    if (!/housing|real estate|development|residential|commercial project|property project|عقار|إسكان|اسكان|مشروع|تطوير|وحدات/i.test(title)) continue;
    if (/dubai|riyadh|saudi|qatar|دبي|الرياض|السعودية|قطر|for sale|for rent|للبيع|للإيجار|للإيجار|advertis|إعلان/i.test(title)) continue;
    if (urls.has(url) || selected.some(existing => similar(existing.headline, title))) continue;
    const topic = topicRules.find(([, pattern]) => pattern.test(title))?.[0] || "development";
    urls.add(url);
    selected.push({ ...item, publisher: item.publisher as Publisher, url, publishedAt: new Date(date).toISOString(), topic, summary: summarize(title, topic) });
  }
  return selected;
}
