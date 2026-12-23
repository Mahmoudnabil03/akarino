"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { env } from "@/lib/env";
import { encryptToken } from "@/lib/encryption/token";
import { deleteGoogleCalendarEvents, synchronizeGoogleAppointmentsForUser } from "@/server/calendar/google";
import { requireUser } from "@/server/auth/session";
import { audit, id, now, readStore, requireRecord, resetDemoStore, resetProductionStore, transact } from "@/server/db/repository";
import type { ChannelConnection, Provider, Role } from "@/server/db/types";
import { actionError, actionOk, type ActionResult } from "./result";

const organizationSchema = z.object({ name: z.string().trim().min(2).max(120), phone: z.string().max(40), email: z.string().email(), timezone: z.string().min(1), start: z.string().regex(/^\d{2}:\d{2}$/), end: z.string().regex(/^\d{2}:\d{2}$/), retentionDays: z.coerce.number().int().min(30).max(3650) });

export async function updateOrganizationAction(input: unknown): Promise<ActionResult> {
  try {
    const user = await requireUser(["admin"]); const values = organizationSchema.parse(input);
    await transact((store) => {
      Object.assign(store.organization, { name: values.name, phone: values.phone, email: values.email, timezone: values.timezone, retentionDays: values.retentionDays, businessHours: { ...store.organization.businessHours, start: values.start, end: values.end } });
      audit(store, { actorId: user.id, action: "organization.updated", entityType: "organization", entityId: store.organization.id, metadata: { timezone: values.timezone, retentionDays: values.retentionDays } });
    });
    revalidatePath("/settings"); return actionOk("تم حفظ إعدادات المنظمة وساعات العمل.");
  } catch (error) { return actionError(error); }
}

export async function updateNotificationsAction(input: { failedSends: boolean; newDrafts: boolean; appointments: boolean; dailyDigest: boolean }): Promise<ActionResult> {
  try {
    const user = await requireUser(["admin", "manager"]);
    await transact((store) => { store.organization.notifications = input; audit(store, { actorId: user.id, action: "notifications.updated", entityType: "organization", entityId: store.organization.id, metadata: input }); });
    revalidatePath("/settings"); return actionOk("تم حفظ قواعد التنبيهات.");
  } catch (error) { return actionError(error); }
}

export async function addTeamMemberAction(input: { name: string; email: string; role: Role; title: string }): Promise<ActionResult> {
  try {
    const user = await requireUser(["admin"]);
    const values = z.object({ name: z.string().trim().min(3), email: z.string().email(), role: z.enum(["admin", "manager", "agent"]), title: z.string().trim().min(2).max(100) }).parse(input);
    await transact((store) => {
      const existing = store.users.find((item) => item.email.toLowerCase() === values.email.toLowerCase());
      if (existing?.requestedAt && !existing.active) {
        // An admin adding the same email manually approves the pending Google request.
        existing.name = values.name; existing.role = values.role; existing.title = values.title;
        existing.initials = values.name.split(" ").slice(0, 2).map((part) => part[0]).join(" ");
        existing.active = true; delete existing.requestedAt;
        audit(store, { actorId: user.id, action: "team.member_approved", entityType: "user", entityId: existing.id, metadata: { role: existing.role, email: existing.email, via: "manual_add" } });
        return;
      }
      if (existing) throw new Error("البريد مسجل بالفعل في الفريق.");
      const member = { id: id("user"), organizationId: store.organization.id, ...values, initials: values.name.split(" ").slice(0, 2).map((part) => part[0]).join(" "), active: true };
      store.users.push(member); audit(store, { actorId: user.id, action: "team.member_added", entityType: "user", entityId: member.id, metadata: { role: member.role, email: member.email } });
    });
    revalidatePath("/settings");
    return actionOk(env.isDemo
      ? "أُضيف العضو محليًا ويمكنه استخدام كلمة المرور التجريبية."
      : "أُضيف العضو إلى المنظمة. يمكنه تسجيل الدخول عبر Firebase بالبريد المسجل هنا بعد إنشاء حسابه في Firebase.");
  } catch (error) { return actionError(error); }
}

export async function setViewAllAction(userId: string, allowed: boolean): Promise<ActionResult> {
  try {
    const actor = await requireUser(["admin"]);
    await transact((store) => {
      const member = requireRecord(store.users.find((item) => item.id === userId), "عضو الفريق");
      if (member.role !== "manager") throw new Error("عرض كل السجلات متاح لمدير المبيعات فقط.");
      member.canViewAll = allowed;
      audit(store, { actorId: actor.id, action: "team.manager_view_all_updated", entityType: "user", entityId: member.id, metadata: { allowed } });
    });
    revalidatePath("/", "layout");
    return actionOk(allowed ? "مُكّن عرض كل السجلات لمدير المبيعات." : "عُطّل عرض كل السجلات لمدير المبيعات.");
  } catch (error) { return actionError(error); }
}

export async function toggleTeamMemberAction(userId: string): Promise<ActionResult> {
  try {
    const actor = await requireUser(["admin"]);
    await transact((store) => {
      const member = requireRecord(store.users.find((item) => item.id === userId), "عضو الفريق");
      if (member.id === actor.id) throw new Error("لا يمكنك تعطيل حسابك الحالي.");
      member.active = !member.active; audit(store, { actorId: actor.id, action: member.active ? "team.member_enabled" : "team.member_disabled", entityType: "user", entityId: member.id, metadata: {} });
      if (!member.active) {
        store.conversations.filter((conversation) => conversation.assigneeId === member.id && conversation.status !== "resolved").forEach((conversation) => { conversation.assigneeId = undefined; });
        store.leads.filter((lead) => lead.assigneeId === member.id).forEach((lead) => { lead.assigneeId = undefined; lead.updatedAt = now(); });
      }
    });
    revalidatePath("/settings"); return actionOk("تم تحديث حالة العضو.");
  } catch (error) { return actionError(error); }
}

export async function approveTeamMemberAction(userId: string, role: Role = "agent"): Promise<ActionResult> {
  try {
    const actor = await requireUser(["admin"]);
    const values = z.object({ userId: z.string().min(1), role: z.enum(["admin", "manager", "agent"]) }).parse({ userId, role });
    await transact((store) => {
      const member = requireRecord(store.users.find((item) => item.id === values.userId), "طلب الانضمام");
      if (!member.requestedAt || member.active) throw new Error("طلب الانضمام غير متاح للموافقة.");
      const titles: Record<Role, string> = { admin: "مدير النظام", manager: "مدير مبيعات", agent: "مسؤول مبيعات" };
      member.role = values.role;
      member.title = titles[values.role];
      member.active = true;
      delete member.requestedAt;
      audit(store, { actorId: actor.id, action: "team.member_approved", entityType: "user", entityId: member.id, metadata: { role: member.role, email: member.email } });
    });
    revalidatePath("/settings"); revalidatePath("/today");
    return actionOk("تمت الموافقة على العضو. يمكنه الآن تسجيل الدخول عبر Google.");
  } catch (error) { return actionError(error); }
}

export async function rejectTeamMemberAction(userId: string): Promise<ActionResult> {
  try {
    const actor = await requireUser(["admin"]);
    const values = z.object({ userId: z.string().min(1) }).parse({ userId });
    await transact((store) => {
      const member = requireRecord(store.users.find((item) => item.id === values.userId), "طلب الانضمام");
      if (!member.requestedAt || member.active) throw new Error("طلب الانضمام غير متاح للرفض.");
      store.users = store.users.filter((item) => item.id !== member.id);
      audit(store, { actorId: actor.id, action: "team.join_rejected", entityType: "user", entityId: member.id, metadata: { email: member.email } });
    });
    revalidatePath("/settings");
    return actionOk("تم رفض طلب الانضمام وحذفه من قائمة الفريق.");
  } catch (error) { return actionError(error); }
}

export async function disconnectChannelAction(provider: Provider): Promise<ActionResult> {
  try {
    const user = await requireUser(["admin"]);
    await transact((store) => {
      const channel = requireRecord(store.channels.find((item) => item.provider === provider), "القناة");
      if (provider === "simulator") throw new Error("المحاكي جزء من بيئة الاختبار ولا يحتاج فصلًا.");
      channel.status = "disconnected"; channel.detail = "فُصل الاتصال بواسطة مدير النظام. أعد الربط لاستئناف الاستقبال والإرسال.";
      delete store.secrets.meta[channel.id];
      audit(store, { actorId: user.id, action: "channel.disconnected", entityType: "channel", entityId: channel.id, metadata: { provider } });
    });
    revalidatePath("/settings"); revalidatePath("/today"); return actionOk("فُصلت القناة وحُذف رمزها المخزن.");
  } catch (error) { return actionError(error); }
}

// WhatsApp Cloud API uses a pasted System-user token (not the Facebook Page OAuth flow used by
// Messenger/Instagram). The token and phone_number_id are validated against Graph before storage.
export async function connectWhatsAppAction(input: { accessToken: string; phoneNumberId: string }): Promise<ActionResult> {
  try {
    const user = await requireUser(["admin"]);
    const values = z.object({ accessToken: z.string().trim().min(20).max(2000), phoneNumberId: z.string().trim().regex(/^\d{6,20}$/) }).parse(input);
    let displayName = "";
    try {
      const response = await fetch(`https://graph.facebook.com/${env.metaGraphVersion}/${values.phoneNumberId}?${new URLSearchParams({ fields: "display_phone_number,verified_name", access_token: values.accessToken })}`, { signal: AbortSignal.timeout(12_000) });
      const payload = await response.json() as { display_phone_number?: string; verified_name?: string; error?: { message?: string } };
      if (!response.ok) throw new Error(payload.error?.message || "رفض Graph API الرمز أو معرّف الرقم.");
      displayName = payload.verified_name || payload.display_phone_number || values.phoneNumberId;
    } catch (error) {
      if (error instanceof Error && error.name !== "FetchError") throw error;
      throw new Error("تعذر التحقق من الرمز لدى Meta. تحقق من الشبكة وأعد المحاولة.");
    }
    await transact((store) => {
      let channel = store.channels.find((item) => item.provider === "whatsapp");
      if (!channel) {
        channel = { id: id("channel"), organizationId: store.organization.id, provider: "whatsapp", accountName: "WhatsApp", status: "disconnected", capabilities: ["رسائل خاصة", "ردود نصية"], detail: "أضف رمز WhatsApp Cloud API ومعرّف رقم الهاتف من الإعدادات، ثم فعّل webhook الاستقبال المشترك." };
        store.channels.push(channel);
      }
      const wa: ChannelConnection = channel;
      store.secrets.meta[wa.id] = { encryptedToken: encryptToken(values.accessToken) };
      wa.status = "connected"; wa.lastSyncAt = now();
      wa.accountName = displayName;
      wa.detail = "تم الربط عبر WhatsApp Cloud API. تأكد من تفعيل webhook الاستقبال واختبار رسالة من رقم مصرّح به.";
      audit(store, { actorId: user.id, action: "whatsapp.connected", entityType: "channel", entityId: wa.id, metadata: { provider: "whatsapp", phoneNumberId: values.phoneNumberId } });
    });
    revalidatePath("/settings"); revalidatePath("/today");
    return actionOk("تم ربط WhatsApp بنجاح. فعّل webhook الاستقبال من لوحة Meta ثم أرسل رسالة اختبار.");
  } catch (error) { return actionError(error); }
}

export async function updateCalendarConnectionAction(connectionId: string, calendarId: string): Promise<ActionResult> {
  try {
    const user = await requireUser();
    const normalized = calendarId.trim();
    if (!normalized || normalized.length > 300) throw new Error("معرف التقويم غير صالح.");
    let ownerId = ""; let previousCalendarId = ""; let changed = false; const movedEventIds: string[] = [];
    await transact((store) => {
      const connection = requireRecord(store.calendarConnections.find((item) => item.id === connectionId), "اتصال التقويم");
      if (user.role !== "admin" && connection.userId !== user.id) throw new Error("يمكنك تعديل تقويمك المتصل فقط.");
      ownerId = connection.userId;
      previousCalendarId = connection.calendarId;
      changed = previousCalendarId !== normalized;
      connection.calendarId = normalized; connection.lastSyncAt = now();
      if (changed) {
        store.appointments
          .filter((item) => item.agentId === connection.userId && item.googleEventId && (item.status === "confirmed" || item.status === "proposed"))
          .forEach((item) => {
            movedEventIds.push(item.googleEventId!);
            delete item.googleEventId;
            item.syncStatus = "pending"; item.syncError = undefined; item.updatedAt = now();
          });
      }
      audit(store, { actorId: user.id, action: "calendar.selected", entityType: "calendar_connection", entityId: connectionId, metadata: { calendarId: connection.calendarId, previousCalendarId: changed ? previousCalendarId : undefined } });
    });
    if (changed) {
      if (previousCalendarId && movedEventIds.length) {
        try { await deleteGoogleCalendarEvents(ownerId, previousCalendarId, movedEventIds); } catch { /* best-effort cleanup of the old calendar */ }
      }
      try { await synchronizeGoogleAppointmentsForUser(ownerId); } catch { /* failures stay visible on each appointment */ }
      revalidatePath("/settings"); revalidatePath("/calendar"); revalidatePath("/today");
      return actionOk("تم حفظ التقويم المختار ومزامنة المواعيد القائمة.");
    }
    revalidatePath("/settings"); return actionOk("تم حفظ التقويم المختار للأحداث الجديدة.");
  } catch (error) { return actionError(error); }
}

export async function disconnectGoogleAction(targetUserId: string): Promise<ActionResult> {
  try {
    const user = await requireUser();
    if (user.role !== "admin" && user.id !== targetUserId) throw new Error("يمكنك فصل تقويمك المتصل فقط.");
    await transact((store) => {
      delete store.secrets.google[targetUserId];
      store.calendarConnections.filter((item) => item.userId === targetUserId).forEach((item) => { item.status = "disconnected"; delete item.youtubeChannelId; });
      const youtube = store.channels.find((item) => item.provider === "youtube");
      const remainingConnected = store.calendarConnections.some((item) => item.userId !== targetUserId && item.provider === "google" && item.status === "connected" && Boolean(store.secrets.google[item.userId]?.encryptedRefreshToken));
      if (youtube) {
        if (remainingConnected) {
          youtube.status = "connected";
        } else {
          youtube.status = "disconnected";
          youtube.detail = "فُصل حساب Google. أعد الربط لاستئناف YouTube والتقويم.";
        }
      }
      audit(store, { actorId: user.id, action: "google.disconnected", entityType: "user", entityId: targetUserId, metadata: {} });
    });
    revalidatePath("/settings"); return actionOk("فُصل Google وحُذفت رموز الوصول والتحديث المخزنة.");
  } catch (error) { return actionError(error); }
}

export async function markNotificationsReadAction(): Promise<ActionResult> {
  try {
    const user = await requireUser();
    await transact((store) => {
      store.notifications.forEach((item) => {
        if (item.userId === user.id || (user.role === "admin" && item.userId === undefined)) item.read = true;
      });
      audit(store, { actorId: user.id, action: "notifications.read", entityType: "organization", entityId: store.organization.id, metadata: {} });
    });
    revalidatePath("/", "layout"); return actionOk("تم تعليم التنبيهات كمقروءة.");
  } catch (error) { return actionError(error); }
}

export async function resetDemoAction(): Promise<ActionResult> {
  try {
    const user = await requireUser(["admin"]);
    if (!env.isDemo) throw new Error("إعادة الضبط متاحة في الوضع التجريبي فقط.");
    await resetDemoStore();
    const store = await readStore();
    await transact((current) => audit(current, { actorId: user.id, action: "demo.reset", entityType: "organization", entityId: store.organization.id, metadata: {} }));
    revalidatePath("/", "layout"); return actionOk("عادت بيانات العرض إلى حالتها الأصلية.");
  } catch (error) { return actionError(error); }
}

export async function initializeProductionDataAction(confirmation: string): Promise<ActionResult> {
  try {
    const user = await requireUser(["admin"]);
    if (confirmation !== "INITIALIZE") throw new Error("اكتب INITIALIZE للتأكيد.");
    if (!env.productionAdminEmail.trim()) throw new Error("أضف PRODUCTION_ADMIN_EMAIL قبل تهيئة بيانات الإنتاج.");
    await resetProductionStore();
    await transact((store) => audit(store, { actorId: "user-production-admin", action: "production.initialized", entityType: "organization", entityId: store.organization.id, metadata: { initializedBy: user.email } }));
    revalidatePath("/", "layout");
    return actionOk("تمت تهيئة مساحة إنتاج نظيفة. استورد الوحدات الحقيقية وأضف الفريق قبل استقبال العملاء.");
  } catch (error) { return actionError(error); }
}
