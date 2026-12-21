"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { env, hasFirebaseAuth } from "@/lib/env";
import { verifyFirebaseIdToken } from "@/server/auth/firebase";
import { buildBootstrapAdmin, buildPendingMember } from "@/server/auth/bootstrap-admin";
import { DEMO_SESSION_COOKIE, FIREBASE_SESSION_COOKIE } from "@/server/auth/session";
import { audit, id, now, readStore, transact } from "@/server/db/repository";
import { actionError, actionOk, type ActionResult } from "./result";

const loginSchema = z.object({ email: z.string().email(), password: z.string().min(1) });

// Demo login. Only available while DEMO_MODE is enabled; production uses Firebase Auth.
export async function loginAction(input: { email: string; password: string }): Promise<ActionResult> {
  try {
    const credentials = loginSchema.parse(input);
    if (!env.isDemo) return { ok: false, message: "المصادقة التجريبية معطلة. سجّل الدخول عبر Firebase أو فعّل DEMO_MODE للتطوير فقط." };
    const store = await readStore();
    const user = store.users.find((item) => item.email.toLowerCase() === credentials.email.toLowerCase());
    if (!user || credentials.password !== env.demoPassword) return { ok: false, message: "استخدم بيانات الدخول التجريبية الموضحة أسفل النموذج." };
    const cookieStore = await cookies();
    cookieStore.set(DEMO_SESSION_COOKIE, user.id, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 12 });
    return actionOk("تم تسجيل الدخول.");
  } catch (error) { return actionError(error); }
}

// Establishes the server session from a Firebase ID token. The token is verified
// statelessly against Google's public certificates; membership is matched by email.
export async function firebaseLoginAction(idToken: string): Promise<ActionResult> {
  try {
    if (!hasFirebaseAuth) return { ok: false, message: "Firebase Authentication غير مفعّل في هذه البيئة." };
    const session = await verifyFirebaseIdToken(idToken);
    if (!session?.email) return { ok: false, message: "تعذر التحقق من جلسة Firebase. أعد تسجيل الدخول." };
    if (!session.emailVerified) return { ok: false, id: "email-unverified", message: "تحقق من بريدك الإلكتروني قبل تسجيل الدخول. أعد إرسال رسالة التحقق من هنا." };
    const store = await readStore();
    const account = store.users.find((item) => item.email.toLowerCase() === session.email.toLowerCase());
    if (!account) return { ok: false, message: "هذا البريد غير مسجل في فريق عقارينو. تواصل مع مدير النظام لإضافته." };
    if (!account.active) return { ok: false, message: account.requestedAt ? "طلب انضمامك قيد المراجعة من مدير النظام. سجّل الدخول بعد الموافقة عليه." : "تم تعطيل هذا الحساب. تواصل مع مدير النظام." };
    const cookieStore = await cookies();
    cookieStore.set(FIREBASE_SESSION_COOKIE, idToken, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 });
    return actionOk("تم تسجيل الدخول.");
  } catch (error) { return actionError(error); }
}

// Google sign-in. Existing members log in normally; a brand-new user becomes the
// super admin only by supplying the correct ADMIN_SETUP_CODE (one-time bootstrap).
export async function firebaseGoogleAuthAction(idToken: string, setupCode = ""): Promise<ActionResult> {
  try {
    if (!hasFirebaseAuth) return { ok: false, message: "Firebase Authentication غير مفعّل في هذه البيئة." };
    const session = await verifyFirebaseIdToken(idToken);
    if (!session?.email) return { ok: false, message: "تعذر التحقق من جلسة Firebase. أعد تسجيل الدخول." };
    if (!session.emailVerified) return { ok: false, id: "email-unverified", message: "تحقق من بريدك الإلكتروني قبل تسجيل الدخول. أعد إرسال رسالة التحقق من هنا." };
    const email = session.email.toLowerCase();
    const store = await readStore();
    const existing = store.users.find((item) => item.email.toLowerCase() === email);
    const cookieStore = await cookies();
    const establish = (message: string) => {
      cookieStore.set(FIREBASE_SESSION_COOKIE, idToken, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 });
      return actionOk(message);
    };
    if (existing) {
      if (!existing.active) {
        return { ok: false, message: existing.requestedAt ? "طلب انضمامك قيد المراجعة من مدير النظام. سجّل الدخول بعد الموافقة عليه." : "تم تعطيل هذا الحساب. تواصل مع مدير النظام." };
      }
      return establish("تم تسجيل الدخول.");
    }
    if (!env.adminSetupCode || setupCode !== env.adminSetupCode) {
      return { ok: false, message: "هذا البريد غير مسجل في فريق عقارينو. أنشئ حسابًا جديدًا من صفحة إنشاء الحساب للانضمام إلى الفريق، أو تواصل مع المدير." };
    }
    const member = buildBootstrapAdmin(session, store.organization.id);
    await transact((current) => {
      if (current.users.some((item) => item.email.toLowerCase() === email)) return;
      current.users.push(member);
      audit(current, { actorId: member.id, action: "auth.google_admin_bootstrap", entityType: "user", entityId: member.id, metadata: { email: member.email, provider: "google" } });
    });
    return establish("تم إنشاء حساب مدير النظام وتسجيل الدخول.");
  } catch (error) { return actionError(error); }
}

// Shared team sign-up flow for Google and email/password accounts. Existing active members are
// signed in directly; a new account creates a pending (inactive) team member plus an admin
// notification. Once an admin approves the request in Settings → Team, the member can sign in.
async function processTeamSignUp(idToken: string, options: { displayName?: string; provider: "google" | "password" }): Promise<ActionResult> {
  try {
    if (!hasFirebaseAuth) return { ok: false, message: "Firebase Authentication غير مفعّل في هذه البيئة." };
    const session = await verifyFirebaseIdToken(idToken);
    if (!session?.email) return { ok: false, message: "تعذر التحقق من جلسة Firebase. أعد تسجيل الدخول." };
    if (!session.emailVerified) return { ok: false, id: "email-unverified", message: "تحقق من بريدك الإلكتروني قبل تسجيل الدخول. أعد إرسال رسالة التحقق من هنا." };
    const email = session.email.toLowerCase();
    const displayName = options.displayName?.trim() || session.name;
    const outcome = await transact((store) => {
      const existing = store.users.find((item) => item.email.toLowerCase() === email);
      if (existing) {
        if (existing.active) return "active" as const;
        if (existing.requestedAt) return "pending" as const;
        return "disabled" as const;
      }
      const timestamp = now();
      const member = buildPendingMember({ email, name: displayName }, store.organization.id, timestamp);
      store.users.push(member);
      store.notifications.unshift({
        id: id("notice"),
        organizationId: store.organization.id,
        title: "طلب انضمام جديد",
        detail: `${member.name} · ${email}`,
        kind: "review",
        href: "/settings?tab=team",
        read: false,
        createdAt: timestamp,
      });
      audit(store, { actorId: member.id, action: "team.join_requested", entityType: "user", entityId: member.id, metadata: { email, name: member.name, provider: options.provider } });
      return "created" as const;
    });
    if (outcome === "disabled") return { ok: false, message: "تم تعطيل هذا الحساب. تواصل مع مدير النظام." };
    if (outcome === "active") {
      const cookieStore = await cookies();
      cookieStore.set(FIREBASE_SESSION_COOKIE, idToken, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 });
      return actionOk("تم تسجيل الدخول.", "active");
    }
    return actionOk(options.provider === "password"
      ? "تم إرسال طلب الانضمام. سيظهر بريدك لمدير النظام للموافقة عليه، وبعدها يمكنك تسجيل الدخول بالبريد وكلمة المرور."
      : "تم إرسال طلب الانضمام. سيظهر بريدك لمدير النظام للموافقة عليه، وبعدها يمكنك تسجيل الدخول.", "pending");
  } catch (error) { return actionError(error); }
}

// Google sign-up for team members.
export async function firebaseGoogleSignUpAction(idToken: string): Promise<ActionResult> {
  return processTeamSignUp(idToken, { provider: "google" });
}

// Email/password sign-up for team members. The display name comes from the sign-up form because
// Firebase email/password ID tokens do not carry a `name` claim.
export async function firebaseEmailSignUpAction(idToken: string, name: string): Promise<ActionResult> {
  const parsed = z.string().trim().min(2).max(80).safeParse(name);
  if (!parsed.success) return { ok: false, message: "اكتب اسمك الكامل (حرفان على الأقل)." };
  return processTeamSignUp(idToken, { displayName: parsed.data, provider: "password" });
}

export async function logoutAction(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(DEMO_SESSION_COOKIE);
  cookieStore.delete(FIREBASE_SESSION_COOKIE);
  redirect("/login");
}
