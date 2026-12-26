import { InboxWorkspace } from "@/components/inbox/inbox-workspace";
import { requireUser } from "@/server/auth/session";
import { getAppState } from "@/server/db/repository";
import { ServerLocalized } from "@/components/i18n/server-localized";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";
export const metadata = { title: "الرسائل" };

export default async function InboxPage({ searchParams }: { searchParams: Promise<{ conversation?: string; simulator?: string }> }) {
  // Agents receive only their assigned conversations; unassigned (e.g. webhook) messages
  // stay visible to admins until they are assigned.
  const [user, params] = await Promise.all([requireUser(), searchParams]);
  const state = await getAppState(user);
  // The simulator is a development/testing tool: it is only reachable when demo mode is on.
  return <ServerLocalized><InboxWorkspace state={state} user={user} initialConversationId={params.conversation} openSimulator={env.isDemo && params.simulator === "true"} isDemo={env.isDemo} /></ServerLocalized>;
}
