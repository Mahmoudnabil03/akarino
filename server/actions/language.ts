"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { isLanguage, type Language } from "@/lib/i18n/types";

export async function setLanguageAction(language: Language): Promise<void> {
  if (!isLanguage(language)) return;
  const cookieStore = await cookies();
  cookieStore.set("akarino-language", language, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 365 });
  revalidatePath("/", "layout");
}
