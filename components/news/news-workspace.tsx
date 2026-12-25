"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bookmark, BookmarkCheck, ExternalLink, RefreshCw, Search, TrendingUp } from "lucide-react";
import type { DevelopmentNews, NewsFeedState, NewsTopic } from "@/lib/development-news";
import { deriveNewsTrends, developerRegistry, newsArticleHref, newsTopicLabels, newsTopicTones, publishers } from "@/lib/development-news";
import type { NewsBookmark } from "@/server/db/types";
import { toggleNewsBookmarkAction } from "@/server/actions/news-bookmarks";
import { refreshDevelopmentNewsAction } from "@/server/actions/development-news";
import { useI18n } from "@/components/i18n/i18n-provider";
import { LocalizedTree } from "@/components/i18n/localized-tree";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { useToast } from "@/components/ui/toast";
import { formatNumber } from "@/lib/utils";

type NewsTab = "all" | NewsTopic | "saved";

const tabs: Array<{ id: NewsTab; label: string }> = [
  { id: "all", label: "الكل" },
  { id: "launch", label: "مشروعات جديدة" },
  { id: "delivery", label: "تسليمات" },
  { id: "construction", label: "إنشاءات" },
  { id: "policy", label: "سياسات وقوانين" },
  { id: "market", label: "السوق والعروض" },
  { id: "saved", label: "المحفوظات" },
];

export function NewsWorkspace({ feed, bookmarks, asOf, initialFilters }: {
  feed?: NewsFeedState;
  bookmarks: NewsBookmark[];
  asOf: number;
  initialFilters?: { topic?: string; location?: string; developer?: string; q?: string };
}) {
  const router = useRouter();
  const { toast } = useToast();
  const { language } = useI18n();
  const [topic, setTopic] = useState<NewsTab>(() => initialFilters?.topic && tabs.some(tab => tab.id === initialFilters.topic) ? initialFilters.topic as NewsTab : "all");
  const [location, setLocation] = useState(initialFilters?.location || "all");
  const [developer, setDeveloper] = useState(initialFilters?.developer || "all");
  const [query, setQuery] = useState(initialFilters?.q || "");
  const [status, setStatus] = useState<"idle" | "loading" | "saved" | "error">("idle");
  const [pendingUrl, setPendingUrl] = useState("");
  const date = new Intl.DateTimeFormat(language === "ar" ? "ar-EG" : "en-GB", { dateStyle: "medium", timeZone: "Africa/Cairo" });
  const time = new Intl.DateTimeFormat(language === "ar" ? "ar-EG" : "en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Cairo" });
  const articles = useMemo(() => feed?.articles ?? [], [feed]);
  const stale = !feed?.lastSuccessfulAt || asOf - Date.parse(feed.lastSuccessfulAt) > 2 * 3600000;
  // Filters live in the URL so agents can share or bookmark a filtered view.
  useEffect(() => {
    const url = new URL(window.location.href);
    for (const [key, value] of Object.entries({ topic: topic === "all" ? undefined : topic, location: location === "all" ? undefined : location, developer: developer === "all" ? undefined : developer, q: query || undefined })) {
      if (!value) url.searchParams.delete(key);
      else url.searchParams.set(key, value);
    }
    window.history.replaceState(null, "", url);
  }, [topic, location, developer, query]);

  const savedUrls = useMemo(() => new Set(bookmarks.map(item => item.url)), [bookmarks]);
  const trends = useMemo(() => deriveNewsTrends(articles, asOf), [articles, asOf]);
  const locationOptions = useMemo(() => {
    const found = new Map<string, { ar: string; en: string }>();
    for (const article of articles) if (article.location) found.set(article.location.en, article.location);
    return [...found.values()];
  }, [articles]);
  const developerOptions = useMemo(() => {
    const used = new Set(articles.flatMap(article => article.developers ?? []));
    return developerRegistry.filter(entry => used.has(entry.id));
  }, [articles]);

  const filtered = useMemo(() => articles.filter(article => {
    if (topic !== "all" && topic !== "saved" && article.topic !== topic) return false;
    if (location !== "all" && article.location?.en !== location) return false;
    if (developer !== "all" && !(article.developers ?? []).includes(developer)) return false;
    if (query && !`${article.headline} ${article.snippet ?? ""} ${article.sourceName ?? ""}`.toLowerCase().includes(query.toLowerCase())) return false;
    return true;
  }), [articles, topic, location, developer, query]);

  async function refresh() {
    setStatus("loading");
    try {
      const result = await refreshDevelopmentNewsAction();
      setStatus(result.ok ? "saved" : "error");
      router.refresh();
    } catch { setStatus("error"); }
  }

  async function toggleBookmark(input: { url: string; headline: string; sourceName?: string; publishedAt?: string }) {
    setPendingUrl(input.url);
    try {
      const result = await toggleNewsBookmarkAction(input);
      toast(result.message, !result.ok);
      if (result.ok) router.refresh();
    } catch { toast("تعذر حفظ الخبر. حاول مرة أخرى.", true); }
    finally { setPendingUrl(""); }
  }

  async function copyLink(url: string) {
    try { await navigator.clipboard.writeText(url); toast("تم نسخ الرابط."); }
    catch { toast("تعذر نسخ الرابط.", true); }
  }

  // The headline link stretches over the whole card, so tapping anywhere opens the in-app
  // reader; filter chips and share/save actions stay above the overlay via z-10.
  const articleCard = (article: DevelopmentNews) => <article key={article.url} className="relative flex min-w-0 flex-col rounded border border-line bg-surface p-4 transition hover:border-line-strong hover:bg-surface-2/60">
    <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-muted">
      <span className="font-semibold text-ink-soft" data-no-translate>{article.sourceName ?? publishers[article.publisher]}</span>
      <span aria-hidden="true">·</span>
      <time dateTime={article.publishedAt}>{date.format(new Date(article.publishedAt))}</time>
      <Badge tone={newsTopicTones[article.topic]} className="ms-auto">{newsTopicLabels[article.topic][language]}</Badge>
    </div>
    <h3 className="break-words text-sm font-semibold leading-6"><Link href={newsArticleHref(article.url)} className="after:absolute after:inset-0 after:content-[''] hover:text-accent focus-visible:underline" dir="auto" data-no-translate>{article.headline}</Link></h3>
    <p className="mt-2 text-xs leading-6 text-muted" dir="auto" data-no-translate>{article.snippet ?? article.summary[language]}</p>
    {(article.location || !!article.developers?.length) && <div className="relative z-10 mt-3 flex flex-wrap gap-1.5">
      {article.location && <button type="button" className="badge badge-white" title={language === "ar" ? "تصفية حسب المنطقة" : "Filter by location"} onClick={() => setLocation(article.location!.en)}>{language === "ar" ? article.location.ar : article.location.en}</button>}
      {article.developers?.map(devId => { const entry = developerRegistry.find(item => item.id === devId); return entry && <button key={devId} type="button" className="badge badge-blue" title={language === "ar" ? "تصفية حسب المطور" : "Filter by developer"} onClick={() => setDeveloper(devId)}>{language === "ar" ? entry.ar : entry.en}</button>; })}
    </div>}
    <div className="relative z-10 mt-auto flex flex-wrap items-center gap-x-1 gap-y-2 pt-3 text-xs">
      <a href={article.url} target="_blank" rel="noreferrer" className="link inline-flex items-center gap-1 px-1.5 py-1">قراءة الخبر الأصلي <ExternalLink size={13} /></a>
      <a href={`https://wa.me/?text=${encodeURIComponent(`${article.headline}\n${article.url}`)}`} target="_blank" rel="noreferrer" className="link inline-flex items-center gap-1 px-1.5 py-1">مشاركة على واتساب</a>
      <button type="button" className="link inline-flex items-center gap-1 px-1.5 py-1" onClick={() => void copyLink(article.url)}>نسخ الرابط</button>
      <button type="button" className="link ms-auto inline-flex items-center gap-1 px-1.5 py-1 disabled:opacity-50" disabled={pendingUrl === article.url} onClick={() => void toggleBookmark(article)} aria-pressed={savedUrls.has(article.url)}>
        {savedUrls.has(article.url) ? <BookmarkCheck size={14} /> : <Bookmark size={14} />}{savedUrls.has(article.url) ? "محفوظ" : "حفظ"}
      </button>
    </div>
  </article>;

  const bookmarkCard = (bookmark: NewsBookmark) => <article key={bookmark.id} className="relative flex min-w-0 flex-col rounded border border-line bg-surface p-4 transition hover:border-line-strong hover:bg-surface-2/60">
    <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-muted">
      <span className="font-semibold text-ink-soft" data-no-translate>{bookmark.sourceName || "أخبار العقار المصرية"}</span>
      <span aria-hidden="true">·</span>
      <time dateTime={bookmark.publishedAt || bookmark.createdAt}>{date.format(new Date(bookmark.publishedAt || bookmark.createdAt))}</time>
    </div>
    <h3 className="break-words text-sm font-semibold leading-6"><Link href={newsArticleHref(bookmark.url)} className="after:absolute after:inset-0 after:content-[''] hover:text-accent focus-visible:underline" dir="auto" data-no-translate>{bookmark.headline}</Link></h3>
    <div className="relative z-10 mt-auto flex flex-wrap items-center gap-x-1 gap-y-2 pt-3 text-xs">
      <a href={bookmark.url} target="_blank" rel="noreferrer" className="link inline-flex items-center gap-1 px-1.5 py-1">قراءة الخبر الأصلي <ExternalLink size={13} /></a>
      <a href={`https://wa.me/?text=${encodeURIComponent(`${bookmark.headline}\n${bookmark.url}`)}`} target="_blank" rel="noreferrer" className="link inline-flex items-center gap-1 px-1.5 py-1">مشاركة على واتساب</a>
      <button type="button" className="link inline-flex items-center gap-1 px-1.5 py-1" onClick={() => void copyLink(bookmark.url)}>نسخ الرابط</button>
      <button type="button" className="link ms-auto inline-flex items-center gap-1 px-1.5 py-1 disabled:opacity-50" disabled={pendingUrl === bookmark.url} onClick={() => void toggleBookmark({ url: bookmark.url, headline: bookmark.headline, sourceName: bookmark.sourceName, publishedAt: bookmark.publishedAt })}>
        <BookmarkCheck size={14} />إزالة من المحفوظات
      </button>
    </div>
  </article>;

  return <LocalizedTree><div className="page">
    <PageHeader title="أخبار السوق العقاري" description="أخبار المشروعات والتسليمات والسياسات والعروض من مصادر مصرية ودولية." actions={<Button variant="secondary" onClick={() => void refresh()} loading={status === "loading"}><RefreshCw size={16} />تحديث الأخبار</Button>} />

    <div className="mb-4 space-y-2">
      <p className="text-xs text-muted">{feed?.lastSuccessfulAt ? <>آخر تحديث ناجح · <time dateTime={feed.lastSuccessfulAt}>{time.format(new Date(feed.lastSuccessfulAt))}</time></> : "لم يتم تحديث الأخبار بعد."}</p>
      {stale && <p className="rounded bg-amber-pale p-3 text-xs text-amber-ink">الأخبار قديمة أو غير متاحة حاليًا.</p>}
      {!!feed?.failedPublishers.length && <p className="text-xs text-muted">بعض المصادر غير متاحة حاليًا.</p>}
      <p role="status" className="text-xs text-muted">{status === "saved" ? "تم تحديث الأخبار." : status === "error" ? "تعذر تحديث الأخبار. تحقق من إعدادات المصادر." : ""}</p>
    </div>

    {topic !== "saved" && trends.total > 0 && <section className="surface mb-5 p-4" aria-label="اتجاهات آخر ٧ أيام">
      <h2 className="flex items-center gap-2 text-sm font-semibold"><TrendingUp size={16} className="text-accent" />اتجاهات آخر ٧ أيام</h2>
      <div className="mt-3 flex flex-wrap gap-2">
        {trends.locations.map(item => <button key={item.en} type="button" className="badge badge-white" onClick={() => setLocation(item.en)}>{language === "ar" ? item.ar : item.en} <span className="tabular font-semibold">{formatNumber(item.count)}</span></button>)}
        {trends.topics.slice(0, 4).map(item => <button key={item.topic} type="button" className="badge badge-white" onClick={() => setTopic(item.topic)}>{newsTopicLabels[item.topic][language]} <span className="tabular font-semibold">{formatNumber(item.count)}</span></button>)}
      </div>
    </section>}

    <div className="mb-4 flex flex-wrap gap-2" aria-label="أقسام الأخبار">
      {tabs.map(tab => <Button key={tab.id} size="sm" variant={topic === tab.id ? "primary" : "secondary"} aria-pressed={topic === tab.id} onClick={() => setTopic(tab.id)}>
        {tab.label}{tab.id === "saved" && bookmarks.length > 0 && <span className="tabular"> ({formatNumber(bookmarks.length)})</span>}
      </Button>)}
    </div>

    {topic !== "saved" && <div className="filter-bar">
      <div className="relative min-w-[220px] flex-1"><Search size={16} className="absolute start-3 top-3 text-muted" /><input className="field ps-9" aria-label="ابحث في الأخبار" placeholder="ابحث في الأخبار…" value={query} onChange={(event) => setQuery(event.target.value)} /></div>
      <select className="field" aria-label="المنطقة" value={location} onChange={(event) => setLocation(event.target.value)}><option value="all">كل المناطق</option>{locationOptions.map(option => <option key={option.en} value={option.en}>{language === "ar" ? option.ar : option.en}</option>)}</select>
      <select className="field" aria-label="المطور" value={developer} onChange={(event) => setDeveloper(event.target.value)}><option value="all">كل المطورين</option>{developerOptions.map(entry => <option key={entry.id} value={entry.id}>{language === "ar" ? entry.ar : entry.en}</option>)}</select>
      <span className="ms-auto text-xs text-muted">{`${formatNumber(filtered.length)} خبر`}</span>
    </div>}

    {topic === "saved"
      ? <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{[...bookmarks].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(bookmarkCard)}
          {!bookmarks.length && <div className="empty-state col-span-full"><Bookmark size={34} /><h3>لم تحفظ أي خبر بعد.</h3><p>اضغط «حفظ» على أي خبر ليظهر هنا حتى لو خرج من نافذة الأخبار القديمة.</p></div>}
        </div>
      : <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{filtered.map(articleCard)}
          {!filtered.length && <div className="empty-state col-span-full"><Search size={34} /><h3>{articles.length ? "لا توجد أخبار مطابقة" : "لا توجد أخبار بعد."}</h3><p>{articles.length ? "غيّر المرشحات أو امسح البحث." : "اضغط «تحديث الأخبار» لجلب آخر أخبار السوق العقاري."}</p></div>}
        </div>}
  </div></LocalizedTree>;
}
