import { LeadsWorkspace } from "@/components/leads/leads-workspace";
import { requireUser } from "@/server/auth/session";
import { getAppStateForUser } from "@/server/db/repository";
import { ServerLocalized } from "@/components/i18n/server-localized";

export const dynamic = "force-dynamic";
export const metadata = { title: "العملاء المحتملون" };

export default async function LeadsPage({ searchParams }: { searchParams: Promise<{ lead?: string }> }) {
  // Agents receive only their assigned leads; unassigned leads stay in the admin queue.
  const user = await requireUser();
  const [state, params] = await Promise.all([getAppStateForUser(user), searchParams]);
  return <ServerLocalized><LeadsWorkspace state={state} user={user} asOf={new Date().toISOString()} initialLeadId={params.lead} /></ServerLocalized>;
}
