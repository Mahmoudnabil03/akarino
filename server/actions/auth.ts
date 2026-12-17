"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createServerClient } from "@supabase/ssr";
import { z } from "zod";
import { env, hasSupabaseAuth } from "@/lib/env";
import { readStore } from "@/server/db/repository";
import { actionError, actionOk, type ActionResult } from "./result";

const loginSchema = z.object({ email: z.string().email(), password: z.string().min(1) });

export async function loginAction(input: { email: string; password: string }): Promise<ActionResult> {
  try {
    const credentials = loginSchema.parse(input);
    if (hasSupabaseAuth) {
      const cookieStore = await cookies();
      const supabase = createServerClient(env.supabaseUrl, env.supabaseAnonKey, {
        cookies: {
          getAll: () => cookieStore.getAll(),
          setAll: (items) => items.forEach(({ name, value, options }) => cookieStore.set(name, value, options)),
        },
      });
      const { error } = await supabase.auth.signInWithPassword(credentials);
      if (error) return { ok: false, message: "بيانات الدخول غير صحيحة أو الحساب غير مفعل." };
    } else {
      if (!env.isDemo) return { ok: false, message: "المصادقة التجريبية معطلة. اضبط Supabase Auth أو فعّل DEMO_MODE للتطوير فقط." };
      const store = await readStore();
      const user = store.users.find((item) => item.email.toLowerCase() === credentials.email.toLowerCase());
      if (!user || credentials.password !== env.demoPassword) return { ok: false, message: "استخدم بيانات الدخول التجريبية الموضحة أسفل النموذج." };
      const cookieStore = await cookies();
      cookieStore.set("akarino-demo-user", user.id, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 12 });
    }
    return actionOk("تم تسجيل الدخول.");
  } catch (error) { return actionError(error); }
}

export async function logoutAction(): Promise<void> {
  if (hasSupabaseAuth) {
    const cookieStore = await cookies();
    const supabase = createServerClient(env.supabaseUrl, env.supabaseAnonKey, {
      cookies: { getAll: () => cookieStore.getAll(), setAll: (items) => items.forEach(({ name, value, options }) => cookieStore.set(name, value, options)) },
    });
    await supabase.auth.signOut();
  }
  const cookieStore = await cookies();
  cookieStore.delete("akarino-demo-user");
  redirect("/login");
}
