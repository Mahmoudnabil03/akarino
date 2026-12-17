import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createServerClient } from "@supabase/ssr";
import { env, hasSupabaseAuth } from "@/lib/env";
import { readStore } from "@/server/db/repository";
import type { Role, User } from "@/server/db/types";

export async function getCurrentUser(): Promise<User | null> {
  const store = await readStore();
  if (hasSupabaseAuth) {
    const cookieStore = await cookies();
    const supabase = createServerClient(env.supabaseUrl, env.supabaseAnonKey, {
      cookies: { getAll: () => cookieStore.getAll(), setAll: () => undefined },
    });
    const { data } = await supabase.auth.getUser();
    if (!data.user?.email) return null;
    return store.users.find((user) => user.email.toLowerCase() === data.user.email!.toLowerCase() && user.active) || null;
  }
  if (!env.isDemo) return null;
  const cookieStore = await cookies();
  const userId = cookieStore.get("akarino-demo-user")?.value;
  if (!userId) return null;
  return store.users.find((user) => user.id === userId && user.active) || null;
}

export async function requireUser(roles?: Role[]): Promise<User> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (roles && !roles.includes(user.role)) throw new Error("ليست لديك صلاحية لتنفيذ هذا الإجراء.");
  return user;
}
