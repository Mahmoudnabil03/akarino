"use client";

import { localizeReactNode } from "@/lib/i18n/localize";
import { useI18n } from "./i18n-provider";

export function LocalizedTree({ children }: { children: React.ReactNode }) {
  const { language } = useI18n();
  return <>{localizeReactNode(children, language)}</>;
}
