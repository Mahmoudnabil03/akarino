"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ExternalLink, Newspaper, RefreshCw } from "lucide-react";
import { newsArticleHref, publishers, type NewsFeedState } from "@/lib/development-news";
import { refreshDevelopmentNewsAction } from "@/server/actions/development-news";
import { useI18n } from "@/components/i18n/i18n-provider";
import { LocalizedTree } from "@/components/i18n/localized-tree";
import { Button } from "@/components/ui/button";

export function DevelopmentNews({ feed, asOf }: { feed?: NewsFeedState; asOf: number }) {
  const { language } = useI18n();
  const router = useRouter();
  const [status, setStatus] = useState<"idle" | "loading" | "saved" | "error">("idle");
  const date = new Intl.DateTimeFormat(language === "ar" ? "ar-EG" : "en-GB", { dateStyle: "medium", timeZone: "Africa/Cairo" });
  const time = new Intl.DateTimeFormat(language === "ar" ? "ar-EG" : "en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Cairo" });
  const stale = !feed?.lastSuccessfulAt || asOf - Date.parse(feed.lastSuccessfulAt) > 2 * 3600000;
  async function refresh() {
    setStatus("loading");
    try {
      const result = await refreshDevelopmentNewsAction();
      setStatus(result.ok ? "saved" : "error");
      router.refresh();
    } catch { setStatus("error"); }
  }
  return <LocalizedTree><section className="surface mt-6" data-testid="development-news">
    <div className="panel-header flex flex-wrap items-center gap-3">
      <div className="min-w-0 flex-1"><h2 className="flex items-center gap-2"><Newspaper size={19} />أخبار التطوير العقاري في مصر</h2>
        <p className="mt-1 text-xs text-muted">آخر أخبار المشروعات والتسليمات والسياسات العقارية</p></div>
      <Link href="/news" className="link text-sm">عرض كل الأخبار</Link>
      <Button variant="secondary" size="sm" onClick={() => void refresh()} loading={status === "loading"}><RefreshCw size={15} />تحديث الأخبار</Button>
    </div>
    <div className="p-5">
      <p className="mb-3 text-xs text-muted">{feed?.lastSuccessfulAt ? <>آخر تحديث ناجح · <time dateTime={feed.lastSuccessfulAt}>{time.format(new Date(feed.lastSuccessfulAt))}</time></> : "لم يتم تحديث الأخبار بعد."}</p>
      {stale && <p className="mb-3 rounded bg-amber-pale p-3 text-xs text-amber-ink">الأخبار قديمة أو غير متاحة حاليًا.</p>}
      {!!feed?.failedPublishers.length && <p className="mb-3 text-xs text-muted">بعض المصادر غير متاحة حاليًا.</p>}
      <p role="status" className="text-xs text-muted">{status === "saved" ? "تم تحديث الأخبار." : status === "error" ? "تعذر تحديث الأخبار. تحقق من إعدادات المصادر." : ""}</p>
      <div className="grid gap-3 md:grid-cols-3">{feed?.articles.slice(0, 3).map(article => <article key={article.url} className="relative min-w-0 rounded border border-line p-4 transition hover:border-line-strong hover:bg-surface-2/60">
        <p className="mb-2 text-xs text-muted"><span data-no-translate>{article.sourceName ?? publishers[article.publisher]}</span> · <time dateTime={article.publishedAt}>{date.format(new Date(article.publishedAt))}</time></p>
        <h3 className="break-words text-sm font-semibold"><Link href={newsArticleHref(article.url)} className="after:absolute after:inset-0 after:content-[''] hover:text-accent focus-visible:underline" dir="auto" data-no-translate>{article.headline}</Link></h3>
        <p className="mt-2 text-xs leading-6 text-muted" dir="auto" data-no-translate>{article.snippet ?? article.summary[language]}</p>
        <a href={article.url} target="_blank" rel="noreferrer" className="link relative z-10 mt-2 inline-flex items-center gap-1 text-xs">قراءة الخبر الأصلي <ExternalLink size={13} /></a>
      </article>)}</div>
      {!feed?.articles.length && <p className="text-sm text-muted">لا توجد أخبار عقارية متاحة للعرض.</p>}
    </div>
  </section></LocalizedTree>;
}
