import type { Metadata } from "next";
import { LegalDocumentView } from "@/components/legal/legal-document";
import { termsDocument } from "@/lib/legal/documents";
import { getLanguage } from "@/lib/i18n/language";

export async function generateMetadata({ searchParams }: { searchParams: Promise<{ lang?: string }> }): Promise<Metadata> {
  const [params, cookieLanguage] = await Promise.all([searchParams, getLanguage()]);
  const language = params.lang === "en" ? "en" : params.lang === "ar" ? "ar" : cookieLanguage;
  if (language === "en") {
    return {
      title: "Terms of use",
      description: "Terms of use for Akarino real estate sales management: accounts, workspaces, acceptable use, and AI responsibilities.",
    };
  }
  return {
    title: "شروط الاستخدام",
    description: "شروط استخدام منصة عقارينو لإدارة مبيعات العقارات: الحسابات ومساحات العمل والاستخدام المقبول ومسؤوليات الذكاء الاصطناعي.",
  };
}

export default async function TermsPage({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  const [params, cookieLanguage] = await Promise.all([searchParams, getLanguage()]);
  const initialLanguage = params.lang === "en" ? "en" : params.lang === "ar" ? "ar" : cookieLanguage;
  return <main className="min-h-dvh bg-surface"><LegalDocumentView document={termsDocument} initialLanguage={initialLanguage} /></main>;
}
