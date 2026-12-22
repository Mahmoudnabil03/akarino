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

function dateKeyFromParts(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function addDays(dateKey: string, days: number): string {
  const [year, month, day] = dateKey.split("-").map(Number);
  const shifted = new Date(Date.UTC(year, month - 1, day + days));
  return dateKeyFromParts(shifted.getUTCFullYear(), shifted.getUTCMonth() + 1, shifted.getUTCDate());
}

function weekdayOf(dateKey: string): number {
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

export function cairoTomorrow(messageTimestamp: string): string | null {
  const timestamp = Date.parse(messageTimestamp);
  if (!Number.isFinite(timestamp)) return null;
  const [year, month, day] = localParts(timestamp);
  return dateKeyFromParts(year, month, day + 1);
}

const ARABIC_MONTHS: Record<string, number> = {
  يناير: 1, فبراير: 2, مارس: 3, أبريل: 4, ابريل: 4, مايو: 5, يونيو: 6, يونيه: 6, يوليو: 7, يوليه: 7,
  أغسطس: 8, اغسطس: 8, سبتمبر: 9, أكتوبر: 10, اكتوبر: 10, نوفمبر: 11, ديسمبر: 12,
};
const ENGLISH_MONTHS: Record<string, number> = {
  january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12,
};
// JS weekday numbers: Sunday = 0 … Saturday = 6.
const WEEKDAYS: Record<string, number> = {
  الأحد: 0, الاحد: 0, الاثنين: 1, الاتنين: 1, الثلاثاء: 2, الأربعاء: 3, الاربعاء: 3, الخميس: 4, الجمعة: 5, السبت: 6,
  sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6,
};
function expandYear(dateKey: string, today: string): string {
  if (dateKey >= today) return dateKey;
  const [year, month, day] = dateKey.split("-").map(Number);
  return dateKeyFromParts(year + 1, month, day);
}

/**
 * Resolve only unambiguous date and time expressions for automatic booking.
 * Supports Egyptian Arabic, Franco-Arabic and English day names, numeric and named months,
 * day-after-tomorrow, ص/م meridiem suffixes, and keeps ambiguous forms as drafts (null).
 */
export function explicitCairoTime(quote: string, messageTimestamp: string): string | null {
  const timestamp = Date.parse(messageTimestamp);
  if (!Number.isFinite(timestamp)) return null;
  const text = quote
    .replace(/[٠-٩۰-۹]/g, digit => {
      const code = digit.charCodeAt(0);
      return String(code >= 0x6f0 ? code - 0x6f0 : code - 0x660);
    })
    .toLowerCase();
  const [year, month, day] = localParts(timestamp);
  const today = dateKeyFromParts(year, month, day);

  let date: string | null = text.match(/(?<!\d)\d{4}-\d{2}-\d{2}(?!\d)/)?.[0] || null;
  if (!date) {
    if (/بعد\s*بكرة|بعد\s*بكره|\bday after tomorrow\b/.test(text)) date = addDays(today, 2);
    else if (/بكرة|بكره|\btomorrow\b|\bbokra\b/.test(text)) date = addDays(today, 1);
    else if (/النهارده|اليوم|\btoday\b/.test(text)) date = today;
  }
  if (!date) {
    const weekdayMatch = text.match(/(?:يوم\s+)?(السبت|الأحد|الاحد|الاثنين|الاتنين|الثلاثاء|الأربعاء|الاربعاء|الخميس|الجمعة)/)
      || text.match(/\b(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/);
    if (weekdayMatch) {
      const target = WEEKDAYS[weekdayMatch[1]];
      const delta = (target - weekdayOf(today) + 7) % 7;
      if (delta === 0) return null; // Same weekday is ambiguous (today or a full week later).
      date = addDays(today, delta);
    }
  }
  if (!date) {
    const numeric = text.match(/(?<![\d/])(\d{1,2})\s*\/\s*(\d{1,2})(?![\d/])/);
    if (numeric) {
      const dayNumber = Number(numeric[1]);
      const monthNumber = Number(numeric[2]);
      if (monthNumber < 1 || monthNumber > 12 || dayNumber < 1 || dayNumber > 31) return null;
      date = expandYear(dateKeyFromParts(year, monthNumber, dayNumber), today);
    }
  }
  if (!date) {
    const arabicMonths = Object.keys(ARABIC_MONTHS).join("|");
    const namedArabic = text.match(new RegExp(`(?<!\\d)(\\d{1,2})\\s+(${arabicMonths})(?![\\u0600-\\u06FF])`));
    const namedEnglish = text.match(/\b(\d{1,2})\s+(january|february|march|april|may|june|july|august|september|october|november|december)\b/);
    const dayNumber = namedArabic ? Number(namedArabic[1]) : namedEnglish ? Number(namedEnglish[1]) : 0;
    const monthNumber = namedArabic ? ARABIC_MONTHS[namedArabic[2]] : namedEnglish ? ENGLISH_MONTHS[namedEnglish[2]] : 0;
    if (dayNumber >= 1 && dayNumber <= 31 && monthNumber >= 1 && monthNumber <= 12) {
      const candidate = dateKeyFromParts(year, monthNumber, dayNumber);
      // A named date already past this year rolls to next year; today stays today.
      date = candidate < today ? dateKeyFromParts(year + 1, monthNumber, dayNumber) : candidate;
    }
  }

  const prefix = text.match(/(?:الساعة|الساعه|ساعة|ساعه|\bat\b|\bsa3a\b)\s*(\d{1,2})(?::(\d{2}))?(?:\s*([صم])(?=\s|$|[،,.!?]))?/);
  const meridiemStart = "(?:صباح|الصبح|صباحا|مساء|العصر|ب?العصر|بعد الضهر|ب?الليل|ب?المسا|am\\b|pm\\b|[صم](?=\\s|$|[،,.!?]))";
  const bare = prefix ? null
    : text.match(/(?<![\d/])(\d{1,2}):(\d{2})(?:\s*([صم])(?=\s|$|[،,.!?]))?/)
      || text.match(new RegExp(`(?<![\\d/])(\\d{1,2})(?::(\\d{2}))?\\s*(?=${meridiemStart})`));
  const match = prefix || bare;
  if (!date || !match) return null;

  let hour = Number(match[1]);
  const minute = Number(match[2] || 0);
  const suffix = match[3];
  if (!Number.isInteger(hour) || hour > 23 || minute > 59) return null;
  const morningWord = /صباح|الصبح|\bam\b|\ba\.m\./.test(text);
  const afternoonWord = /مساء|العصر|بعد الضهر|بالليل|المسا|\bpm\b|\bp\.m\./.test(text);
  const morning = morningWord || suffix === "ص";
  const afternoon = afternoonWord || suffix === "م";
  if (morning && afternoon) return null;

  if (hour > 12) {
    if (morning) return null;
  } else if (morning || afternoon) {
    if (hour < 1) return null;
    hour = hour % 12 + (afternoon ? 12 : 0);
  } else {
    // A bare 12-hour clock ("الساعة 5") is ambiguous between morning and evening and stays a
    // draft. Two-digit daytime hours (10–12) are read as their 24-hour value (10:00–12:00).
    if (hour < 10) return null;
  }
  return cairoLocalToIso(date, `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`);
}

export function appointmentDecision(input: { requested: boolean; confirmed: boolean; date?: string; time?: string; assignedAgent?: string }):
  { kind: "none" | "notify_admin" | "draft" } | { kind: "book"; start: string } {
  if (!input.requested) return { kind: "none" };
  if (!input.assignedAgent) return { kind: "notify_admin" };
  const start = input.date && input.time ? cairoLocalToIso(input.date, input.time) : null;
  if (!input.confirmed || !start) return { kind: "draft" };
  return { kind: "book", start };
}
