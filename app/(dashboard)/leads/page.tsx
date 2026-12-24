import { LeadsWorkspace } from "@/components/leads/leads-workspace";
import { requireUser } from "@/server/auth/session";
import { getAppState } from "@/server/db/repository";
import { ServerLocalized } from "@/components/i18n/server-localized";

export const dynamic = "force-dynamic";
export const metadata = { title: "العملاء المحتملون" };

export default async function LeadsPage({ searchParams }: { searchParams: Promise<{ lead?: string; assignment?: string }> }) {
  // Agents receive only their assigned leads; unassigned leads stay in the admin queue.
  const [user, params] = await Promise.all([requireUser(), searchParams]);
  const state = await getAppState(user);
  return <ServerLocalized><LeadsWorkspace state={state} user={user} asOf={new Date().toISOString()} initialLeadId={params.lead} initialAssignment={params.assignment} /></ServerLocalized>;
}
