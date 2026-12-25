import { requireUser } from "@/server/auth/session";
import { getAppState } from "@/server/db/repository";
import { ServerLocalized } from "@/components/i18n/server-localized";
import { NewsWorkspace } from "@/components/news/news-workspace";

export const dynamic = "force-dynamic";
export const metadata = { title: "الأخبار" };

export default async function NewsPage({ searchParams }: { searchParams: Promise<{ topic?: string; location?: string; developer?: string; q?: string }> }) {
  const [user, params] = await Promise.all([requireUser(), searchParams]);
  const state = await getAppState(user);
  const asOf = new Date().getTime();
  return <ServerLocalized><NewsWorkspace feed={state.developmentNews} bookmarks={state.newsBookmarks ?? []} asOf={asOf} initialFilters={params} /></ServerLocalized>;
}
