"use client";

import { Moon, Sun } from "lucide-react";
import { useI18n } from "@/components/i18n/i18n-provider";

const STORAGE_KEY = "akarino-theme";

export function applyTheme(theme: "dark" | "light") {
  document.documentElement.setAttribute("data-theme", theme);
  try {
    window.localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // Storage can be unavailable in private browsing; the attribute still applies.
  }
}

export function ThemeToggle({ className = "", label }: { className?: string; label?: string }) {
  const { language } = useI18n();
  const title = label ?? (language === "ar" ? "تبديل المظهر" : "Toggle theme");

  function toggle() {
    const current = document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
    applyTheme(current === "dark" ? "light" : "dark");
  }

  return (
    <button
      type="button"
      className={`icon-btn theme-toggle ${className}`.trim()}
      onClick={toggle}
      aria-label={title}
      title={title}
    >
      <Moon size={18} className="theme-icon-dark" aria-hidden="true" />
      <Sun size={18} className="theme-icon-light" aria-hidden="true" />
    </button>
  );
}
