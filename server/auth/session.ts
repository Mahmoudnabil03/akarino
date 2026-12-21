import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { env, hasFirebaseAuth } from "@/lib/env";
import { verifyFirebaseIdToken } from "@/server/auth/firebase";
import { readStore } from "@/server/db/repository";
import type { Role, User } from "@/server/db/types";

export const FIREBASE_SESSION_COOKIE = "akarino-firebase-session";
export const DEMO_SESSION_COOKIE = "akarino-demo-user";

export async function getCurrentUser(): Promise<User | null> {
  const cookieStore = await cookies();
  if (hasFirebaseAuth) {
    const token = cookieStore.get(FIREBASE_SESSION_COOKIE)?.value;
    if (token) {
      const session = await verifyFirebaseIdToken(token);
      if (!session?.email || !session.emailVerified) return null;
      const store = await readStore();
      return store.users.find((user) => user.email.toLowerCase() === session.email.toLowerCase() && user.active) || null;
    }
  }
  if (!env.isDemo) return null;
  const userId = cookieStore.get(DEMO_SESSION_COOKIE)?.value;
  if (!userId) return null;
  const store = await readStore();
  return store.users.find((user) => user.id === userId && user.active) || null;
}

export async function requireUser(roles?: Role[]): Promise<User> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (roles && !roles.includes(user.role)) throw new Error("ليست لديك صلاحية لتنفيذ هذا الإجراء.");
  return user;
}
