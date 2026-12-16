import { LeadsWorkspace } from "@/components/leads/leads-workspace";
import { getAppState } from "@/server/db/repository";
import { ServerLocalized } from "@/components/i18n/server-localized";

export const dynamic = "force-dynamic";
export const metadata = { title: "العملاء المحتملون" };

export default async function LeadsPage({ searchParams }: { searchParams: Promise<{ lead?: string }> }) {
  const [state, params] = await Promise.all([getAppState(), searchParams]);
  return <ServerLocalized><LeadsWorkspace state={state} initialLeadId={params.lead} /></ServerLocalized>;
}
