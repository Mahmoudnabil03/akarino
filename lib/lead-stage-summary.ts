import type { AppState, Lead } from "@/server/db/types";

export const leadStages = ["new", "qualifying", "qualified", "viewing", "won", "lost"] as const;
export const leadStageNames: Record<Lead["qualification"], string> = {
  new: "جديد", qualifying: "قيد التأهيل", qualified: "مؤهل", viewing: "معاينة", won: "تم البيع", lost: "غير مهتم",
};

export function groupLeadStages(leads: Lead[], state: Pick<AppState, "conversations" | "appointments" | "officeVisits">, asOf: string) {
  const now = Date.parse(asOf);
  return leadStages.map(stage => ({
    stage,
    leads: leads.filter(lead => lead.qualification === stage).map(lead => {
      const conversation = state.conversations.find(item => item.id === lead.conversationId);
      const lastActivity = [lead.updatedAt, conversation?.lastMessageAt].filter((value): value is string => Boolean(value) && Number.isFinite(Date.parse(value!)))
        .sort((a, b) => Date.parse(b) - Date.parse(a))[0];
      const upcoming = [
        ...state.appointments.filter(item => item.contactId === lead.contactId && item.status === "confirmed").map(item => ({ start: item.start, kind: "viewing" as const })),
        ...(state.officeVisits || []).filter(item => item.contactId === lead.contactId && item.status === "confirmed").map(item => ({ start: item.start, kind: "office" as const })),
      ].filter(item => Date.parse(item.start) >= now).sort((a, b) => Date.parse(a.start) - Date.parse(b.start))[0];
      return { lead, lastActivity, nextAppointment: upcoming?.start, nextKind: upcoming?.kind };
    }),
  }));
}
