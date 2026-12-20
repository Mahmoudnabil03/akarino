"use client";

import { useState } from "react";
import Link from "next/link";
import type { LegalDocument, LocalizedText } from "@/lib/legal/documents";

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
        <div className="flex items-center gap-3">
          <span className="brand-mark" aria-hidden="true"><i className="!bg-[#88b9ab]" /><i /><i className="!bg-[#247568]" /></span>
          <span>
            <Link href="/" className="block font-display text-[22px] font-semibold text-[#173f3b]">عقارينو</Link>
            <span className="block text-xs text-[#63716d]">{pick(legal.subtitle)}</span>
          </span>
        </div>
        <div className="flex overflow-hidden rounded-md border border-line" role="group" aria-label="Language">
          <button type="button" onClick={() => setLanguage("ar")} className={`px-3 py-1.5 text-xs font-semibold ${arabic ? "bg-[#247568] text-white" : "bg-white text-[#4e5e59]"}`}>العربية</button>
          <button type="button" onClick={() => setLanguage("en")} className={`px-3 py-1.5 text-xs font-semibold ${!arabic ? "bg-[#247568] text-white" : "bg-white text-[#4e5e59]"}`}>English</button>
        </div>
      </div>

      <h1 className="font-display text-[30px] font-semibold leading-snug text-[#173f3b]">{pick(legal.title)}</h1>
      <p className="mt-2 text-xs font-semibold text-[#89948f]">{pick(legal.updated)}</p>
      <p className="mt-5 rounded-md bg-[#f0f4f1] p-4 text-sm leading-7 text-[#365b52]">{pick(legal.intro)}</p>

      <div className="mt-8 space-y-8">
        {legal.sections.map((section, index) => (
          <section key={index}>
            <h2 className="font-display text-lg font-semibold text-[#173f3b]">{pick(section.heading)}</h2>
            {section.paragraphs?.map((paragraph, pIndex) => (
              <p key={pIndex} className="mt-3 text-sm leading-8 text-[#4e5e59]">{pick(paragraph)}</p>
            ))}
            {section.list && (
              <ul className="mt-3 space-y-2.5">
                {section.list.map((item, itemIndex) => (
                  <li key={itemIndex} className="flex gap-2.5 text-sm leading-7 text-[#4e5e59]">
                    <span aria-hidden="true" className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#247568]" />
                    <span>{pick(item)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>

      <div className="mt-12 flex flex-wrap items-center gap-4 border-t border-line pt-6 text-xs text-[#63716d]">
        <Link href="/privacy" className={legal.slug === "privacy" ? "font-semibold text-[#173f3b]" : "underline"}>{arabic ? "سياسة الخصوصية" : "Privacy Policy"}</Link>
        <Link href="/terms" className={legal.slug === "terms" ? "font-semibold text-[#173f3b]" : "underline"}>{arabic ? "شروط الاستخدام" : "Terms of Use"}</Link>
        <span className="ms-auto">Akarino · عقارينو</span>
      </div>
    </div>
  );
}
