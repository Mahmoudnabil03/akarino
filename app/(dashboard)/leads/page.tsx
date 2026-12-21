import { LeadsWorkspace } from "@/components/leads/leads-workspace";
import { getAppState } from "@/server/db/repository";
import { ServerLocalized } from "@/components/i18n/server-localized";
import { requireUser } from "@/server/auth/session";

export const dynamic = "force-dynamic";
export const metadata = { title: "العملاء المحتملون" };

export default async function LeadsPage({ searchParams }: { searchParams: Promise<{ lead?: string }> }) {
  const [user, params] = await Promise.all([requireUser(), searchParams]);
  const state = await getAppState(user);
  return <ServerLocalized><LeadsWorkspace state={state} user={user} initialLeadId={params.lead} /></ServerLocalized>;
}
