import type { Metadata } from "next";
import { LegalDocumentView } from "@/components/legal/legal-document";
import { privacyDocument } from "@/lib/legal/documents";
import { getLanguage } from "@/lib/i18n/language";

export const metadata: Metadata = {
  title: "سياسة الخصوصية",
  description: "سياسة خصوصية منصة عقارينو لإدارة مبيعات العقارات: البيانات التي نجمعها وكيف نستخدمها ونحميها.",
};

export default async function PrivacyPage({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  const [params, cookieLanguage] = await Promise.all([searchParams, getLanguage()]);
  const initialLanguage = params.lang === "en" ? "en" : params.lang === "ar" ? "ar" : cookieLanguage;
  return <main className="min-h-dvh bg-surface"><LegalDocumentView document={privacyDocument} initialLanguage={initialLanguage} /></main>;
}
