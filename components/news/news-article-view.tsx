"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Bookmark, BookmarkCheck, ExternalLink } from "lucide-react";
import { developerRegistry, newsTopicLabels, newsTopicTones, type NewsArticleContent, type NewsArticleSnapshot } from "@/lib/development-news";
import { toggleNewsBookmarkAction } from "@/server/actions/news-bookmarks";
import { useI18n } from "@/components/i18n/i18n-provider";
import { LocalizedTree } from "@/components/i18n/localized-tree";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/toast";

export function NewsArticleView({ article, content, saved: initialSaved }: {
  article: NewsArticleSnapshot;
  content: NewsArticleContent;
  saved: boolean;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const { language } = useI18n();
  // Local override wins after a toggle so the button reacts immediately; the refreshed
  // server prop becomes the new baseline on the next navigation.
  const [savedOverride, setSavedOverride] = useState<boolean | null>(null);
  const saved = savedOverride ?? initialSaved;
  const [pending, setPending] = useState(false);

  const date = new Intl.DateTimeFormat(language === "ar" ? "ar-EG" : "en-GB", { dateStyle: "full", timeStyle: "short", timeZone: "Africa/Cairo" });
  const publishedAt = article.publishedAt && Number.isFinite(Date.parse(article.publishedAt)) ? date.format(new Date(article.publishedAt)) : undefined;
  // Prefer the real publisher page for sharing/reading when a Google News redirect was resolved.
  const externalUrl = content.resolvedUrl || article.url;
  const sourceName = article.sourceName || (language === "ar" ? "أخبار العقار المصرية" : "Egyptian real estate news");
  const hasBody = content.paragraphs.length > 0;

  async function toggleBookmark() {
    setPending(true);
    try {
      const result = await toggleNewsBookmarkAction({
        url: article.url, headline: article.headline, sourceName: article.sourceName, publishedAt: article.publishedAt,
      });
      toast(result.message, !result.ok);
      if (result.ok) { setSavedOverride(!saved); router.refresh(); }
    } catch { toast("تعذر حفظ الخبر. حاول مرة أخرى.", true); }
    finally { setPending(false); }
  }

  async function copyLink() {
    try { await navigator.clipboard.writeText(externalUrl); toast("تم نسخ الرابط."); }
    catch { toast("تعذر نسخ الرابط.", true); }
  }

  return <LocalizedTree><div className="page">
    <Link href="/news" className="link mb-4 inline-flex items-center gap-1.5 text-sm"><ArrowRight size={15} />العودة إلى الأخبار</Link>

    <article className="mx-auto max-w-3xl rounded border border-line bg-surface p-5 sm:p-8">
      <header className="border-b border-line pb-5">
        <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-muted">
          <span className="font-semibold text-ink-soft" data-no-translate>{sourceName}</span>
          {publishedAt && <><span aria-hidden="true">·</span><time dateTime={article.publishedAt}>{publishedAt}</time></>}
          {article.topic && <Badge tone={newsTopicTones[article.topic]} className="ms-auto">{newsTopicLabels[article.topic][language]}</Badge>}
        </div>
        <h1 className="break-words text-xl font-bold leading-9 sm:text-2xl sm:leading-10" dir="auto" data-no-translate>{article.headline}</h1>
        {(article.location || !!article.developers?.length) && <div className="mt-3 flex flex-wrap gap-1.5">
          {article.location && <Link href={`/news?location=${encodeURIComponent(article.location.en)}`} className="badge badge-white" title={language === "ar" ? "تصفية حسب المنطقة" : "Filter by location"}>{language === "ar" ? article.location.ar : article.location.en}</Link>}
          {article.developers?.map((developerId) => {
            const entry = developerRegistry.find((item) => item.id === developerId);
            return entry && <Link key={developerId} href={`/news?developer=${encodeURIComponent(developerId)}`} className="badge badge-blue" title={language === "ar" ? "تصفية حسب المطور" : "Filter by developer"}>{language === "ar" ? entry.ar : entry.en}</Link>;
          })}
        </div>}
      </header>

      <div className="mt-5">
        {hasBody
          ? <div className="space-y-4">{content.paragraphs.map((paragraph, index) => <p key={index} className="break-words text-[15px] leading-8 text-ink-soft" dir="auto" data-no-translate>{paragraph}</p>)}</div>
          : <div className="space-y-3">
              {(article.snippet || article.summary) && <p className="break-words text-[15px] leading-8 text-ink-soft" dir="auto" data-no-translate>{article.snippet ?? article.summary?.[language]}</p>}
              <p className="rounded border border-dashed border-line bg-surface-2 p-3 text-xs leading-6 text-muted">تعذر جلب نص الخبر الكامل من المصدر الآن. يمكنك قراءة الخبر على الموقع الأصلي.</p>
            </div>}
        {hasBody && content.state !== "full" && <p className="mt-4 rounded border border-dashed border-line bg-surface-2 p-3 text-xs leading-6 text-muted">النص المستخرج مختصر؛ يمكنك قراءة الخبر كاملًا على الموقع الأصلي.</p>}
      </div>

      <footer className="mt-6 border-t border-line pt-5">
        <div className="flex flex-wrap items-center gap-2">
          <a href={externalUrl} target="_blank" rel="noreferrer" className="btn btn-primary btn-sm">قراءة الخبر على الموقع الأصلي <ExternalLink size={14} /></a>
          <a href={`https://wa.me/?text=${encodeURIComponent(`${article.headline}\n${externalUrl}`)}`} target="_blank" rel="noreferrer" className="btn btn-secondary btn-sm">مشاركة على واتساب</a>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => void copyLink()}>نسخ الرابط</button>
          <button type="button" className="btn btn-secondary btn-sm ms-auto disabled:opacity-50" disabled={pending} onClick={() => void toggleBookmark()} aria-pressed={saved}>
            {saved ? <BookmarkCheck size={14} /> : <Bookmark size={14} />}{saved ? "محفوظ" : "حفظ الخبر"}
          </button>
        </div>
        <p className="mt-4 text-xs leading-6 text-muted">المصدر: <a href={externalUrl} target="_blank" rel="noreferrer" className="link" data-no-translate>{sourceName}</a> · النص معروض من صفحة الخبر الأصلية.</p>
      </footer>
    </article>
  </div></LocalizedTree>;
}
