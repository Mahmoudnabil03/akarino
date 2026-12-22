import { InventoryWorkspace } from "@/components/inventory/inventory-workspace";
import { getAppState } from "@/server/db/repository";
import { ServerLocalized } from "@/components/i18n/server-localized";
import { requireUser } from "@/server/auth/session";

export const dynamic = "force-dynamic";
export const metadata = { title: "الوحدات" };

export default async function InventoryPage({ searchParams }: { searchParams: Promise<{ listing?: string; q?: string; type?: string; status?: string; area?: string }> }) {
  const [user, params] = await Promise.all([requireUser(), searchParams]);
  const state = await getAppState(user);
  return <ServerLocalized><InventoryWorkspace state={state} initialListingId={params.listing} initialFilters={params} /></ServerLocalized>;
}
