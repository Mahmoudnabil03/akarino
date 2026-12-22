import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { AppointmentStatus, DraftStatus, ListingStatus, MessageProcessing, Provider } from "@/server/db/types";
import type { Language } from "@/lib/i18n/types";

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

function activeLanguage(): Language {
  if (typeof document !== "undefined") {
    const lang = document.documentElement.lang;
    if (lang === "en") return "en";
  }
  const serverLang = (globalThis as { __akarinoGetServerLanguage?: () => Language | undefined }).__akarinoGetServerLanguage?.();
  if (serverLang === "en") return "en";
  if (typeof globalThis !== "undefined" && (globalThis as { __akarinoLanguage?: Language }).__akarinoLanguage === "en") return "en";
  return "ar";
}

export function setActiveLanguage(language: Language) {
  if (typeof globalThis !== "undefined") (globalThis as { __akarinoLanguage?: Language }).__akarinoLanguage = language;
}

function locale(language?: Language) {
  return (language ?? activeLanguage()) === "en" ? "en-EG" : "ar-EG";
}

export function formatMoney(value: number, currency = "EGP", compact = false): string {
  return new Intl.NumberFormat(locale(), {
    style: "currency", currency, maximumFractionDigits: 0, notation: compact ? "compact" : "standard",
  }).format(value);
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat(locale()).format(value);
}

export function formatDate(value: string, options?: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat(locale(), options || { day: "numeric", month: "short", year: "numeric" }).format(new Date(value));
}

export function formatTime(value: string, timeZone?: string): string {
  return new Intl.DateTimeFormat(locale(), { hour: "numeric", minute: "2-digit", timeZone }).format(new Date(value));
}

export function dateKeyInTimeZone(value: Date | string, timezone: string): string {
  const date = value instanceof Date ? value : new Date(value);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function greetingForDate(value: Date | string, timezone: string): "صباح الخير" | "مساء الخير" {
  const date = value instanceof Date ? value : new Date(value);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    hour: "numeric",
    hourCycle: "h23",
  }).formatToParts(date);
  const hour = Number(parts.find((part) => part.type === "hour")?.value ?? "0");
  return hour < 12 ? "صباح الخير" : "مساء الخير";
}

export function followUpStatus(value: string | undefined, now: Date = new Date()): "none" | "due" | "overdue" {
  if (!value) return "none";
  const due = new Date(value);
  if (Number.isNaN(due.getTime())) return "none";
  return due.getTime() < now.getTime() ? "overdue" : "due";
}

export function relativeTime(value: string): string {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(value).getTime()) / 60000));
  const lang = activeLanguage();
  if (minutes < 1) return lang === "en" ? "now" : "الآن";
  if (minutes < 60) return lang === "en" ? minutes + " min ago" : "منذ " + formatNumber(minutes) + " د";
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return lang === "en" ? hours + " hr ago" : "منذ " + formatNumber(hours) + " س";
  const days = Math.floor(hours / 24);
  return lang === "en" ? days + " day" + (days === 1 ? "" : "s") + " ago" : "منذ " + formatNumber(days) + " يوم";
}

export const providerLabels: Record<Provider, string> = {
  simulator: "المحاكي", whatsapp: "WhatsApp", messenger: "Messenger", instagram: "Instagram", tiktok: "TikTok", youtube: "YouTube",
};

export const listingStatusLabels: Record<ListingStatus, string> = {
  draft: "مسودة", available: "متاح", reserved: "محجوز", rented: "مؤجر", sold: "مباع", inactive: "غير نشط",
};

export const draftStatusLabels: Record<DraftStatus, string> = {
  pending: "بانتظار المراجعة", approved: "معتمدة", rejected: "مرفوضة", stale: "قديمة", sent: "تم الإرسال", failed: "فشل الإرسال",
};

export const appointmentStatusLabels: Record<AppointmentStatus, string> = {
  proposed: "مقترح", confirmed: "مؤكد", completed: "تمت", cancelled: "ملغاة",
};

export const intentLabels: Record<string, string> = {
  PROPERTY_SEARCH: "بحث عن وحدة", PRICE_QUESTION: "سؤال عن السعر", PRICE_NEGOTIATION: "تفاوض على السعر",
  GENERAL_QUESTION: "سؤال عام", INITIAL_QUALIFICATION: "تأهيل أولي", APPOINTMENT: "طلب معاينة",
  HUMAN_REQUEST: "طلب مسؤول", CONTRACT_OR_PAYMENT: "تعاقد أو دفع", COMPLAINT: "شكوى", NO_MATCH: "لا يوجد مطابق",
};

export const reasonLabels: Record<string, string> = {
  PRICE_NEGOTIATION: "تفاوض على السعر", LOW_CONFIDENCE: "ثقة منخفضة", CUSTOMER_REQUESTED_HUMAN: "العميل طلب مسؤولًا",
  APPOINTMENT_CONFIRMATION: "تأكيد معاينة", PUBLIC_COMMENT_PRIVACY: "خصوصية تعليق عام", CONTRACT_OR_PAYMENT: "تعاقد أو دفع",
  INVENTORY_UNCERTAINTY: "عدم يقين من المخزون",
};

export function messageProcessingLabel(processing: MessageProcessing): string {
  if (processing.status === "pending") return "قيد التحليل";
  if (processing.status === "completed") return "تم تحليل الرسالة";
  if (processing.status === "failed") return "فشل تحليل الرسالة";
  if (processing.reason === "stale_message") return "لم تُحلَّل — رسالة قديمة";
  return "لم يُشغَّل التحليل — النموذج غير متاح";
}

export function messageProcessingTone(processing: MessageProcessing): "amber" | "green" | "red" | "neutral" {
  if (processing.status === "pending") return "amber";
  if (processing.status === "completed") return "green";
  if (processing.status === "failed") return "red";
  return "neutral";
}

export function safeJson<T>(value: string): T | null {
  try { return JSON.parse(value) as T; } catch { return null; }
}
