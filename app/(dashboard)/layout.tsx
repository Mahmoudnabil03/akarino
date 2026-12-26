import { AppShell } from "@/components/layout/app-shell";
import { requireUser } from "@/server/auth/session";
import { getAppState } from "@/server/db/repository";
import { RealtimeRefresh } from "@/components/layout/realtime-refresh";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  // Role-scoped state: nav badges, global search, and the notification bell only reflect
  // records the signed-in user is allowed to see.
  const user = await requireUser();
  const state = await getAppState(user);
  return <AppShell user={user} state={state} isDemo={env.isDemo}><RealtimeRefresh initialRevision={state.revision} />{children}</AppShell>;
}
