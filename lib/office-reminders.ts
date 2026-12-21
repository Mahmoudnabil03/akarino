import type { Appointment, OfficeVisit } from "@/server/db/types";
import { getOfficeDay, isSameOfficeDay } from "./office-time";

function wallParts(date: Date, timeZone: string): Record<string, string> {
  return Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(date).map(part => [part.type, part.value]));
}

export function officeInputValue(date: Date, timeZone: string): string {
  const p = wallParts(date, timeZone);
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

export function officeDateTimeToIso(value: string, timeZone: string): string {
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value)) throw new Error("Invalid office time");
  const target = Date.parse(value + "Z");
  if (!Number.isFinite(target)) throw new Error("Invalid office time");
  let guess = target;
  for (let i = 0; i < 4; i++) {
    const p = wallParts(new Date(guess), timeZone);
    const displayed = Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}Z`);
    const delta = target - displayed;
    if (!delta && officeInputValue(new Date(guess), timeZone) === value) return new Date(guess).toISOString();
    guess += delta;
  }
  throw new Error("This office time does not exist");
}

export function buildOfficeMorningReminders(visits: OfficeVisit[], now: Date, timeZone: string, morning: string) {
  const parts = wallParts(now, timeZone);
  const currentTime = `${parts.hour}:${parts.minute}`;
  const threshold = /^([01]\d|2[0-3]):[0-5]\d$/.test(morning) ? morning : "09:00";
  if (currentTime < threshold) return [];
  const date = getOfficeDay(now, timeZone).dateKey;
  const groups = new Map<string, string[]>();
  for (const visit of visits) {
    if (visit.status !== "confirmed" || !isSameOfficeDay(visit.start, now, timeZone)) continue;
    groups.set(visit.agentId, [...(groups.get(visit.agentId) || []), visit.id]);
  }
  return [...groups].map(([agentId, visitIds]) => ({ agentId, date, visitIds: visitIds.sort() }));
}

export function officeVisitEnd(visit: Pick<OfficeVisit, "start" | "durationMinutes">): string {
  return new Date(Date.parse(visit.start) + (visit.durationMinutes || 30) * 60000).toISOString();
}

export function officeAgentConflict(
  agentId: string, start: string, end: string, visits: OfficeVisit[], appointments: Appointment[], excludeVisitId?: string,
): boolean {
  const overlaps = (otherStart: string, otherEnd: string) => Date.parse(start) < Date.parse(otherEnd) && Date.parse(end) > Date.parse(otherStart);
  return visits.some(visit => visit.id !== excludeVisitId && visit.agentId === agentId && visit.status === "confirmed" && overlaps(visit.start, officeVisitEnd(visit)))
    || appointments.some(item => item.agentId === agentId && item.status === "confirmed" && overlaps(item.start, item.end));
}
