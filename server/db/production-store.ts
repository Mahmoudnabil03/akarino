import "server-only";
import { env } from "@/lib/env";
import type { AppState, StoreData } from "./types";

const ORG = "org-akarino";

export function createProductionStore(): StoreData {
  if (!env.productionAdminEmail.trim()) throw new Error("PRODUCTION_ADMIN_EMAIL is required before initializing production data.");
  const nowIso = new Date().toISOString();
  const admin = {
    id: "user-production-admin", organizationId: ORG,
    name: env.productionAdminName.trim() || "مدير النظام",
    email: env.productionAdminEmail.trim().toLowerCase(), role: "admin" as const,
    title: "مدير النظام", initials: (env.productionAdminName.trim() || "مدير النظام").split(" ").slice(0, 2).map((part) => part[0]).join(" "), active: true,
  };
  const playbook = "ابدأ بالرد على سؤال العميل مباشرة. استخدم عربي مصري مهذب وطبيعي، واسأل سؤالًا أو سؤالين فقط في كل مرة. لا تَعِد بخصم أو توفر غير مؤكد. رشح وحدتين كحد أقصى من البيانات الحالية، واختم بخطوة واضحة للمعاينة أو التواصل مع مسؤول المبيعات.";
  const state: AppState = {
    revision: 0,
    organization: {
      id: ORG, name: env.organizationName.trim() || "عقارينو", nameEn: "Akarino", slug: "akarino", timezone: "Africa/Cairo",
      businessHours: { start: "10:00", end: "20:00", workdays: [0, 1, 2, 3, 4, 6] },
      phone: env.organizationPhone.trim(), email: env.organizationEmail.trim() || admin.email, retentionDays: 730,
      notifications: { failedSends: true, newDrafts: true, appointments: true, dailyDigest: false },
      playbook,
    },
    users: [admin],
    channels: [
      { id: "channel-sim", organizationId: ORG, provider: "simulator", accountName: "محاكي عقارينو", status: "connected", capabilities: ["رسائل خاصة", "تعليقات عامة", "ردود نصية"], detail: "المحاكي متاح للاختبار الداخلي فقط." },
      { id: "channel-wa", organizationId: ORG, provider: "whatsapp", accountName: "WhatsApp", status: "disconnected", capabilities: ["رسائل خاصة", "ردود نصية"], detail: "أضف رمز WhatsApp Cloud API ومعرّف رقم الهاتف من الإعدادات، ثم فعّل webhook الاستقبال المشترك." },
      { id: "channel-meta", organizationId: ORG, provider: "messenger", accountName: "Messenger", status: "disconnected", capabilities: ["رسائل خاصة", "ردود نصية"], detail: "اربط صفحة فيسبوك عبر Meta OAuth ثم فعّل webhook الاستقبال." },
      { id: "channel-ig", organizationId: ORG, provider: "instagram", accountName: "Instagram", status: "disconnected", capabilities: ["رسائل خاصة", "تعليقات عامة"], detail: "اربط حساب Instagram الاحترافي المرتبط بالصفحة." },
      { id: "channel-yt", organizationId: ORG, provider: "youtube", accountName: "YouTube", status: "disconnected", capabilities: ["تعليقات عامة", "ردود عامة"], detail: "اربط Google لتفعيل قراءة تعليقات YouTube والرد عليها." },
      { id: "channel-tt", organizationId: ORG, provider: "tiktok", accountName: "TikTok", status: "unsupported", capabilities: [], detail: "التكامل مغلق حتى منح صلاحيات API رسمية." },
    ],
    listings: [], contacts: [], conversations: [], messages: [], leads: [], drafts: [], feedback: [], appointments: [], calendarConnections: [], knowledge: [],
    agentVersions: [{ id: "agent-production-v1", organizationId: ORG, version: "1.0", status: "active", knowledgeIds: [], playbook, createdAt: nowIso, activatedAt: nowIso }],
    evaluations: [], imports: [], auditLogs: [], notifications: [],
    automation: { globalEnabled: false, rules: [
      { provider: "all", intent: "GENERAL_QUESTION", enabled: false },
      { provider: "all", intent: "PROPERTY_SEARCH", enabled: false },
      { provider: "all", intent: "INITIAL_QUALIFICATION", enabled: false },
    ] },
    learningSignals: [],
  };
  return { ...state, secrets: { meta: {}, google: {}, webhookEvents: [] } };
}
