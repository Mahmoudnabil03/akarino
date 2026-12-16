import type { Appointment } from "@/server/db/types";

export function appointmentsOverlap(startA: Date, endA: Date, startB: Date, endB: Date): boolean {
  return startA < endB && endA > startB;
}

export function findAppointmentConflict(
  appointments: Appointment[],
  candidate: Pick<Appointment, "agentId" | "listingId" | "start" | "end" | "status">,
  ignoreId?: string,
): Appointment | undefined {
  if (candidate.status !== "confirmed") return undefined;
  const start = new Date(candidate.start);
  const end = new Date(candidate.end);
  return appointments.find((appointment) =>
    appointment.id !== ignoreId && appointment.status === "confirmed" &&
    (appointment.agentId === candidate.agentId || appointment.listingId === candidate.listingId) &&
    appointmentsOverlap(start, end, new Date(appointment.start), new Date(appointment.end)),
  );
}

export function validateAppointmentWindow(startValue: string, endValue: string): void {
  const start = new Date(startValue); const end = new Date(endValue);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) throw new Error("موعد المعاينة غير صالح.");
  if (end <= start) throw new Error("وقت النهاية يجب أن يكون بعد وقت البداية.");
  if (end.getTime() - start.getTime() > 4 * 60 * 60 * 1000) throw new Error("مدة المعاينة لا يمكن أن تتجاوز ٤ ساعات.");
  if (end.getTime() - start.getTime() < 15 * 60 * 1000) throw new Error("أقل مدة للمعاينة هي ١٥ دقيقة.");
}
