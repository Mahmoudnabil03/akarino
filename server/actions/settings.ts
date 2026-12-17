"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { env, hasSupabaseAdmin } from "@/lib/env";
import { requireUser } from "@/server/auth/session";
import { audit, id, now, readStore, requireRecord, resetDemoStore, resetProductionStore, transact } from "@/server/db/repository";
import type { Provider, Role } from "@/server/db/types";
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
      if (store.users.some((item) => item.email.toLowerCase() === values.email.toLowerCase())) throw new Error("البريد مسجل بالفعل في الفريق.");
      const member = { id: id("user"), organizationId: store.organization.id, ...values, initials: values.name.split(" ").slice(0, 2).map((part) => part[0]).join(" "), active: true };
      store.users.push(member); audit(store, { actorId: user.id, action: "team.member_added", entityType: "user", entityId: member.id, metadata: { role: member.role, email: member.email } });
    });
    if (hasSupabaseAdmin) {
      try {
        const supabase = createClient(env.supabaseUrl, env.supabaseServiceKey, { auth: { persistSession: false, autoRefreshToken: false } });
        const { error } = await supabase.auth.admin.inviteUserByEmail(values.email, { data: { name: values.name, role: values.role, title: values.title } });
        if (error) throw error;
        revalidatePath("/settings"); return actionOk("أُضيف العضو وأُرسلت دعوة الدخول إلى بريده.");
      } catch {
        revalidatePath("/settings"); return actionOk("أُضيف العضو إلى المنظمة، لكن تعذر إرسال الدعوة من Supabase. أنشئ حسابه يدويًا ثم أعد المحاولة.");
      }
    }
    revalidatePath("/settings"); return actionOk(env.isDemo ? "أُضيف العضو محليًا ويمكنه استخدام كلمة المرور التجريبية. اربط Supabase لإرسال دعوات حقيقية." : "أُضيف العضو إلى المنظمة.");
  } catch (error) { return actionError(error); }
}

export async function toggleTeamMemberAction(userId: string): Promise<ActionResult> {
  try {
    const actor = await requireUser(["admin"]);
    await transact((store) => {
      const member = requireRecord(store.users.find((item) => item.id === userId), "عضو الفريق");
      if (member.id === actor.id) throw new Error("لا يمكنك تعطيل حسابك الحالي.");
      member.active = !member.active; audit(store, { actorId: actor.id, action: member.active ? "team.member_enabled" : "team.member_disabled", entityType: "user", entityId: member.id, metadata: {} });
    });
    revalidatePath("/settings"); return actionOk("تم تحديث حالة العضو.");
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

export async function updateCalendarConnectionAction(connectionId: string, calendarId: string): Promise<ActionResult> {
  try {
    const user = await requireUser();
    if (!calendarId.trim() || calendarId.length > 300) throw new Error("معرف التقويم غير صالح.");
    await transact((store) => {
      const connection = requireRecord(store.calendarConnections.find((item) => item.id === connectionId), "اتصال التقويم");
      if (user.role !== "admin" && connection.userId !== user.id) throw new Error("يمكنك تعديل تقويمك المتصل فقط.");
      connection.calendarId = calendarId.trim(); connection.lastSyncAt = now();
      audit(store, { actorId: user.id, action: "calendar.selected", entityType: "calendar_connection", entityId: connectionId, metadata: { calendarId: connection.calendarId } });
    });
    revalidatePath("/settings"); return actionOk("تم حفظ التقويم المختار للأحداث الجديدة.");
  } catch (error) { return actionError(error); }
}

export async function disconnectGoogleAction(targetUserId: string): Promise<ActionResult> {
  try {
    const user = await requireUser();
    if (user.role !== "admin" && user.id !== targetUserId) throw new Error("يمكنك فصل تقويمك المتصل فقط.");
    await transact((store) => {
      delete store.secrets.google[targetUserId];
      store.calendarConnections.filter((item) => item.userId === targetUserId).forEach((item) => { item.status = "disconnected"; });
      const youtube = store.channels.find((item) => item.provider === "youtube");
      if (youtube) { youtube.status = "disconnected"; youtube.detail = "فُصل حساب Google. أعد الربط لاستئناف YouTube والتقويم."; }
      audit(store, { actorId: user.id, action: "google.disconnected", entityType: "user", entityId: targetUserId, metadata: {} });
    });
    revalidatePath("/settings"); return actionOk("فُصل Google وحُذفت رموز الوصول والتحديث المخزنة.");
  } catch (error) { return actionError(error); }
}

export async function markNotificationsReadAction(): Promise<ActionResult> {
  try {
    const user = await requireUser();
    await transact((store) => { store.notifications.forEach((item) => { item.read = true; }); audit(store, { actorId: user.id, action: "notifications.read", entityType: "organization", entityId: store.organization.id, metadata: {} }); });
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
