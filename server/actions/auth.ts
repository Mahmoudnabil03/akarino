"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { env, hasFirebaseAuth } from "@/lib/env";
import { verifyFirebaseIdToken } from "@/server/auth/firebase";
import { DEMO_SESSION_COOKIE, FIREBASE_SESSION_COOKIE } from "@/server/auth/session";
import { readStore } from "@/server/db/repository";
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
    const store = await readStore();
    const user = store.users.find((item) => item.email.toLowerCase() === session.email.toLowerCase() && item.active);
    if (!user) return { ok: false, message: "هذا البريد غير مسجل في فريق عقارينو. تواصل مع مدير النظام لإضافته." };
    const cookieStore = await cookies();
    cookieStore.set(FIREBASE_SESSION_COOKIE, idToken, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 });
    return actionOk("تم تسجيل الدخول.");
  } catch (error) { return actionError(error); }
}

export async function logoutAction(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(DEMO_SESSION_COOKIE);
  cookieStore.delete(FIREBASE_SESSION_COOKIE);
  redirect("/login");
}
