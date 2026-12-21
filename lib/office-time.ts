export function getOfficeDay(date: Date, timeZone: string): { dateKey: string; period: "morning" | "evening" } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23",
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value || "";
  return { dateKey: `${part("year")}-${part("month")}-${part("day")}`, period: Number(part("hour")) < 12 ? "morning" : "evening" };
}

export function isSameOfficeDay(value: string, date: Date, timeZone: string): boolean {
  const other = new Date(value);
  return !Number.isNaN(other.getTime()) && getOfficeDay(other, timeZone).dateKey === getOfficeDay(date, timeZone).dateKey;
}
