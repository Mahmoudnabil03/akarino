import { SettingsWorkspace } from "@/components/settings/settings-workspace";
import { requireUser } from "@/server/auth/session";
import { getAppState } from "@/server/db/repository";
import { ServerLocalized } from "@/components/i18n/server-localized";
import { env, hasMetaCapi } from "@/lib/env";

export const dynamic = "force-dynamic";
export const metadata = { title: "الإعدادات" };

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ tab?: string; connected?: string; error?: string; reason?: string; provider?: string }> }) {
  const [user, params] = await Promise.all([requireUser(), searchParams]);
  const state = await getAppState(user);
  return <ServerLocalized><SettingsWorkspace state={state} user={user} initialTab={params.tab} connected={params.connected} error={params.error} reason={params.reason} failedProvider={params.provider} appUrl={env.appUrl} capiConfigured={hasMetaCapi} capiDatasetId={env.metaCapiDatasetId} capiTestMode={Boolean(env.metaCapiTestEventCode)} /></ServerLocalized>;
}
