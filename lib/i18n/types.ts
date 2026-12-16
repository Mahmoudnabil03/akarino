export type Language = "ar" | "en";

export function isLanguage(value: string | undefined): value is Language {
  return value === "ar" || value === "en";
}
