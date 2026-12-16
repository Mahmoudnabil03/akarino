import fs from 'node:fs';

fs.writeFileSync('components/i18n/language-switch.tsx', `"use client";

import { Languages } from "lucide-react";
import { useI18n } from "./i18n-provider";

export function LanguageSwitch({ className = "" }: { className?: string }) {
  const { language, setLanguage } = useI18n();
  const next = language === "ar" ? "en" : "ar";
  return <button type="button" className={\`icon-btn min-w-[42px] gap-1.5 px-2 text-xs font-semibold \${className}\`} onClick={() => setLanguage(next)} aria-label={language === "ar" ? "Switch to English" : "التبديل إلى العربية"} title={language === "ar" ? "Switch to English" : "التبديل إلى العربية"}>
    <Languages size={18} /><span>{language === "ar" ? "EN" : "ع"}</span>
  </button>;
}
`);

fs.writeFileSync('components/i18n/i18n-provider.tsx', `"use client";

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
  useEffect(() => {
    setActiveLanguage(language);
    document.documentElement.lang = language;
    document.documentElement.dir = language === "ar" ? "rtl" : "ltr";
    document.cookie = \`akarino-language=\${language}; path=/; max-age=31536000; samesite=lax\`;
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
`);

console.log('fixed');
