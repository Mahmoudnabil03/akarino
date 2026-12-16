import { CalendarWorkspace } from "@/components/calendar/calendar-workspace";
import { getAppState } from "@/server/db/repository";
import { ServerLocalized } from "@/components/i18n/server-localized";

export const dynamic = "force-dynamic";
export const metadata = { title: "المعاينات" };

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ appointment?: string; new?: string; contact?: string; conversation?: string }> }) {
  const [state, params] = await Promise.all([getAppState(), searchParams]);
  return <ServerLocalized><CalendarWorkspace state={state} initialAppointmentId={params.appointment} initialNew={params.new === "true"} initialContactId={params.contact} initialConversationId={params.conversation} /></ServerLocalized>;
}
