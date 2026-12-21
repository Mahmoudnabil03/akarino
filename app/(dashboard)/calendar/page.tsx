import { CalendarWorkspace } from "@/components/calendar/calendar-workspace";
import { getAppState } from "@/server/db/repository";
import { ServerLocalized } from "@/components/i18n/server-localized";
import { requireUser } from "@/server/auth/session";
import { officeInputValue } from "@/lib/office-reminders";

export const dynamic = "force-dynamic";
export const metadata = { title: "المعاينات" };

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ appointment?: string; officeVisit?: string; newOffice?: string; new?: string; contact?: string; conversation?: string }> }) {
  const [state, params, user] = await Promise.all([getAppState(), searchParams, requireUser()]);
  const officeNow = officeInputValue(new Date(), state.organization.timezone);
  return <ServerLocalized><CalendarWorkspace state={state} userId={user.id} officeNow={officeNow} initialOfficeVisitId={params.officeVisit} initialNewOffice={params.newOffice === "true"} initialAppointmentId={params.appointment} initialNew={params.new === "true"} initialContactId={params.contact} initialConversationId={params.conversation} /></ServerLocalized>;
}
