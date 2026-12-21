import { InboxWorkspace } from "@/components/inbox/inbox-workspace";
import { requireUser } from "@/server/auth/session";
import { getAppStateForUser } from "@/server/db/repository";
import { ServerLocalized } from "@/components/i18n/server-localized";

export const dynamic = "force-dynamic";
export const metadata = { title: "الرسائل" };

export default async function InboxPage({ searchParams }: { searchParams: Promise<{ conversation?: string; simulator?: string }> }) {
  // Agents receive only their assigned conversations; unassigned (e.g. webhook) messages
  // stay visible to admins until they are assigned.
  const user = await requireUser();
  const [state, params] = await Promise.all([getAppStateForUser(user), searchParams]);
  return <ServerLocalized><InboxWorkspace state={state} user={user} initialConversationId={params.conversation} openSimulator={params.simulator === "true"} /></ServerLocalized>;
}
