import { AppShell } from "@/components/layout/app-shell";
import { requireUser } from "@/server/auth/session";
import { getAppState } from "@/server/db/repository";
import { RealtimeRefresh } from "@/components/layout/realtime-refresh";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const state = await getAppState(user);
  return <AppShell user={user} state={state}><RealtimeRefresh initialRevision={state.revision} />{children}</AppShell>;
}
