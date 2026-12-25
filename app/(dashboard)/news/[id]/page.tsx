import { notFound } from "next/navigation";
import { requireUser } from "@/server/auth/session";
import { getAppState } from "@/server/db/repository";
import { ServerLocalized } from "@/components/i18n/server-localized";
import { NewsArticleView } from "@/components/news/news-article-view";
import { newsArticleId, publishers, type NewsArticleSnapshot } from "@/lib/development-news";
import { getNewsArticleContent } from "@/server/news/article";

export const dynamic = "force-dynamic";
export const metadata = { title: "الخبر" };

export default async function NewsArticlePage({ params }: { params: Promise<{ id: string }> }) {
  const [user, { id }] = await Promise.all([requireUser(), params]);
  const state = await getAppState(user);
  const article = state.developmentNews?.articles.find((item) => newsArticleId(item.url) === id);
  const bookmark = article ? undefined : state.newsBookmarks?.find((item) => newsArticleId(item.url) === id);
  if (!article && !bookmark) notFound();

  const url = article?.url ?? bookmark!.url;
  const content = await getNewsArticleContent(url);
  const saved = Boolean(state.newsBookmarks?.some((item) => item.url === url));
  // Live feed articles carry the full metadata; a bookmark snapshot keeps old saved
  // articles readable after the 30-day feed pruning window removes them.
  const snapshot: NewsArticleSnapshot = article
    ? {
        url: article.url, headline: article.headline, sourceName: article.sourceName ?? publishers[article.publisher],
        publishedAt: article.publishedAt, topic: article.topic, snippet: article.snippet,
        summary: article.summary, location: article.location, developers: article.developers,
      }
    : {
        url: bookmark!.url, headline: bookmark!.headline, sourceName: bookmark!.sourceName, publishedAt: bookmark!.publishedAt,
      };

  return <ServerLocalized><NewsArticleView article={snapshot} content={content} saved={saved} /></ServerLocalized>;
}
