"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/auth/session";
import { collectDevelopmentNews } from "@/server/news/collector";
import { actionError, actionOk, type ActionResult } from "./result";

export async function refreshDevelopmentNewsAction(): Promise<ActionResult> {
  try {
    await requireUser();
    const feed = await collectDevelopmentNews();
    revalidatePath("/today"); revalidatePath("/news");
    return feed.lastSuccessfulAt && feed.lastSuccessfulAt === feed.lastAttemptAt
      ? actionOk("تم تحديث الأخبار.")
      : { ok: false, message: "تعذر تحديث الأخبار. تحقق من إعدادات المصادر." };
  } catch (error) { return actionError(error); }
}
