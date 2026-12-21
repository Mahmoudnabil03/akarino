const zone = "Africa/Cairo";
const formatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
});

function localParts(timestamp: number) {
  const parts = Object.fromEntries(formatter.formatToParts(timestamp).map(part => [part.type, part.value]));
  return [Number(parts.year), Number(parts.month), Number(parts.day), Number(parts.hour), Number(parts.minute), Number(parts.second)];
}

/** Resolve a Cairo wall-clock time. Missing and repeated DST times need human review. */
export function cairoLocalToIso(date: string, time: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return null;
  const parts = [...date.split("-").map(Number), ...time.split(":").map(Number), 0];
  const [year, month, day, hour, minute] = parts;
  const wall = Date.UTC(year, month - 1, day, hour, minute);
  const check = new Date(wall);
  if (year < 2000 || year > 2100 || check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day || hour > 23 || minute > 59) return null;
  const offsets = new Set([-36, 0, 36].map(hours => {
    const sample = wall + hours * 3600000;
    const [y, m, d, h, min, sec] = localParts(sample);
    return Date.UTC(y, m - 1, d, h, min, sec) - sample;
  }));
  const matches = [...offsets].map(offset => wall - offset).filter(candidate => localParts(candidate).every((part, index) => part === parts[index]));
  return matches.length === 1 ? new Date(matches[0]).toISOString() : null;
}

export function cairoTomorrow(messageTimestamp: string): string | null {
  const timestamp = Date.parse(messageTimestamp);
  if (!Number.isFinite(timestamp)) return null;
  const [year, month, day] = localParts(timestamp);
  return new Date(Date.UTC(year, month - 1, day + 1)).toISOString().slice(0, 10);
}

export function appointmentDecision(input: { requested: boolean; confirmed: boolean; date?: string; time?: string; assignedAgent?: string }):
  { kind: "none" | "notify_admin" | "draft" } | { kind: "book"; start: string } {
  if (!input.requested) return { kind: "none" };
  if (!input.assignedAgent) return { kind: "notify_admin" };
  const start = input.date && input.time ? cairoLocalToIso(input.date, input.time) : null;
  if (!input.confirmed || !start) return { kind: "draft" };
  return { kind: "book", start };
}
