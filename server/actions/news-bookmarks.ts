"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/server/auth/session";
import { id, now, transact } from "@/server/db/repository";
import { actionError, actionOk, type ActionResult } from "./result";

const inputSchema = z.object({
  url: z.string().trim().url().max(2000),
  headline: z.string().trim().min(3).max(300),
  sourceName: z.string().trim().max(120).optional(),
  publishedAt: z.string().datetime().optional(),
});

// Toggles the current user's bookmark for one article. The snapshot fields keep
// the saved list usable after the 30-day news retention window prunes the article.
export async function toggleNewsBookmarkAction(input: unknown): Promise<ActionResult> {
  try {
    const user = await requireUser();
    const values = inputSchema.parse(input);
    const url = new URL(values.url);
    if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("رابط الخبر غير صالح.");
    const canonical = url.toString();
    let saved = false;
    await transact(store => {
      const bookmarks = store.newsBookmarks ||= [];
      const existing = bookmarks.find(item => item.userId === user.id && item.url === canonical);
      if (existing) {
        store.newsBookmarks = bookmarks.filter(item => item !== existing);
        return;
      }
      bookmarks.push({
        id: id("newsmark"), userId: user.id, url: canonical, headline: values.headline,
        sourceName: values.sourceName, publishedAt: values.publishedAt, createdAt: now(),
      });
      saved = true;
    });
    revalidatePath("/news"); revalidatePath("/today");
    return actionOk(saved ? "تم حفظ الخبر في المحفوظات." : "تم إزالة الخبر من المحفوظات.");
  } catch (error) { return actionError(error); }
}
