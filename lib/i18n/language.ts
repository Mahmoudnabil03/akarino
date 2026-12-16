import { cookies } from "next/headers";
import { isLanguage, type Language } from "./types";

export async function getLanguage(): Promise<Language> {
  const cookieStore = await cookies();
  const value = cookieStore.get("akarino-language")?.value;
  return isLanguage(value) ? value : "ar";
}
