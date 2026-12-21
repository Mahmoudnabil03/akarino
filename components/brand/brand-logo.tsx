"use client";

import { useI18n } from "@/components/i18n/i18n-provider";

type BrandLogoProps = {
  className?: string;
  /** Override the active language, e.g. for the standalone legal document language toggle. */
  language?: "ar" | "en";
};

/**
 * Akarino wordmark. The Arabic version renders "عقارينو" and the English version
 * renders "AKARINO". Colour comes from `--logo-color` so the mark is black in
 * light mode and off-white in dark mode.
 */
export function BrandLogo({ className = "", language }: BrandLogoProps) {
  const i18n = useI18n();
  const active = language ?? i18n.language;
  const arabic = active === "ar";

  return (
    <svg
      className={`brand-logo ${className}`.trim()}
      viewBox="0 0 224 64"
      role="img"
      aria-label={arabic ? "عقارينو" : "AKARINO"}
      focusable="false"
    >
      {arabic ? (
        <text x="112" y="47" textAnchor="middle" direction="rtl" className="brand-logo-ar">عقارينو</text>
      ) : (
        <text x="112" y="47" textAnchor="middle" className="brand-logo-en">AKARINO</text>
      )}
    </svg>
  );
}
