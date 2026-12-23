"use client";

import { useState } from "react";
import Link from "next/link";
import type { LegalDocument, LocalizedText } from "@/lib/legal/documents";
import { BrandLogo } from "@/components/brand/brand-logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";

// Legal documents render fully in Arabic or English from structured content.
// The toggle is explicit (not machine-translated) so reviewers and users always
// see the exact wording in either language.
export function LegalDocumentView({ document: legal, initialLanguage }: { document: LegalDocument; initialLanguage: "ar" | "en" }) {
  const [language, setLanguage] = useState<"ar" | "en">(initialLanguage);
  const arabic = language === "ar";
  const pick = (text: LocalizedText) => (arabic ? text.ar : text.en);

  return (
    <div lang={language} dir={arabic ? "rtl" : "ltr"} className="mx-auto w-full max-w-3xl px-6 py-12 sm:px-10">
      <div className="mb-10 flex flex-wrap items-center justify-between gap-3 border-b border-line pb-6">
        <Link href="/" className="brand-lockup">
          <BrandLogo language={language} />
          <span className="brand-sub">{pick(legal.subtitle)}</span>
        </Link>
        <div className="flex items-center gap-2">
          <div className="flex overflow-hidden rounded-md border border-line" role="group" aria-label={arabic ? "اللغة" : "Language"}>
            <button type="button" onClick={() => setLanguage("ar")} className={`px-3 py-1.5 text-xs font-semibold ${arabic ? "bg-lagoon text-on-brand" : "bg-surface text-ink-soft"}`}>{arabic ? "العربية" : "Arabic"}</button>
            <button type="button" onClick={() => setLanguage("en")} className={`px-3 py-1.5 text-xs font-semibold ${!arabic ? "bg-lagoon text-on-brand" : "bg-surface text-ink-soft"}`}>{arabic ? "الإنجليزية" : "English"}</button>
          </div>
          <ThemeToggle label={arabic ? "تبديل المظهر" : "Toggle theme"} />
        </div>
      </div>

      <h1 className="font-display text-[30px] font-semibold leading-snug text-nile-ink">{pick(legal.title)}</h1>
      <p className="mt-2 text-xs font-semibold text-faint">{pick(legal.updated)}</p>
      <p className="mt-5 rounded-md bg-surface-2 p-4 text-sm leading-7 text-ink-soft">{pick(legal.intro)}</p>

      <div className="mt-8 space-y-8">
        {legal.sections.map((section, index) => (
          <section key={index}>
            <h2 className="font-display text-lg font-semibold text-nile-ink">{pick(section.heading)}</h2>
            {section.paragraphs?.map((paragraph, pIndex) => (
              <p key={pIndex} className="mt-3 text-sm leading-8 text-ink-soft">{pick(paragraph)}</p>
            ))}
            {section.list && (
              <ul className="mt-3 space-y-2.5">
                {section.list.map((item, itemIndex) => (
                  <li key={itemIndex} className="flex gap-2.5 text-sm leading-7 text-ink-soft">
                    <span aria-hidden="true" className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-lagoon" />
                    <span>{pick(item)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>

      <div className="mt-12 flex flex-wrap items-center gap-4 border-t border-line pt-6 text-xs text-muted">
        <Link href="/privacy" className={legal.slug === "privacy" ? "font-semibold text-nile-ink" : "underline"}>{arabic ? "سياسة الخصوصية" : "Privacy Policy"}</Link>
        <Link href="/terms" className={legal.slug === "terms" ? "font-semibold text-nile-ink" : "underline"}>{arabic ? "شروط الاستخدام" : "Terms of Use"}</Link>
        <span className="ms-auto">{arabic ? "عقارينو" : "Akarino"}</span>
      </div>
    </div>
  );
}
