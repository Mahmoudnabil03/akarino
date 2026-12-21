import { InboxWorkspace } from "@/components/inbox/inbox-workspace";
import { requireUser } from "@/server/auth/session";
import { getAppState } from "@/server/db/repository";
import { ServerLocalized } from "@/components/i18n/server-localized";

export const dynamic = "force-dynamic";
export const metadata = { title: "الرسائل" };

export default async function InboxPage({ searchParams }: { searchParams: Promise<{ conversation?: string; simulator?: string }> }) {
  const [user, params] = await Promise.all([requireUser(), searchParams]);
  const state = await getAppState(user);
  return <ServerLocalized><InboxWorkspace state={state} user={user} initialConversationId={params.conversation} openSimulator={params.simulator === "true"} /></ServerLocalized>;
}
