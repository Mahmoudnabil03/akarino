"use client";

import { Languages } from "lucide-react";
import { useI18n } from "./i18n-provider";

export function LanguageSwitch({ className = "" }: { className?: string }) {
  const { language, setLanguage } = useI18n();
  const next = language === "ar" ? "en" : "ar";
  return <button type="button" className={`icon-btn min-w-[42px] gap-1.5 px-2 text-xs font-semibold ${className}`} onClick={() => setLanguage(next)} aria-label={language === "ar" ? "Switch to English" : "التبديل إلى العربية"} title={language === "ar" ? "Switch to English" : "التبديل إلى العربية"}>
    <Languages size={18} /><span>{language === "ar" ? "EN" : "ع"}</span>
  </button>;
}
