"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { setLanguageAction } from "@/server/actions/language";
import { setActiveLanguage } from "@/lib/utils";
import type { Language } from "@/lib/i18n/types";

type LanguageContextValue = { language: Language; setLanguage: (language: Language) => void };
const LanguageContext = createContext<LanguageContextValue>({ language: "ar", setLanguage: () => undefined });

export function I18nProvider({ initialLanguage, children }: { initialLanguage: Language; children: React.ReactNode }) {
  const router = useRouter();
  const [language, setLanguageState] = useState<Language>(initialLanguage);
  // Set the active language synchronously during render (both SSR and the first
  // client render) so Intl/relative-time helpers produce identical text on the
  // server and client and hydration does not mismatch.
  setActiveLanguage(language);
  useEffect(() => {
    setActiveLanguage(language);
    document.documentElement.lang = language;
    document.documentElement.dir = language === "ar" ? "rtl" : "ltr";
    document.cookie = `akarino-language=${language}; path=/; max-age=31536000; samesite=lax`;
  }, [language]);
  const setLanguage = useCallback((next: Language) => {
    if (next === language) return;
    setActiveLanguage(next);
    setLanguageState(next);
    void setLanguageAction(next).then(() => router.refresh());
  }, [language, router]);
  const value = useMemo(() => ({ language, setLanguage }), [language, setLanguage]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useI18n() { return useContext(LanguageContext); }
