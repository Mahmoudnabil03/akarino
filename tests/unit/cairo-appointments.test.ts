import { describe, expect, it } from "vitest";
import { cairoLocalToIso, explicitCairoTime } from "@/lib/cairo-appointments";

// Message timestamps are fixed Cairo moments so "today/tomorrow/weekday" resolution is stable.
// 2026-12-22 is a Tuesday in Cairo (UTC+2).
const TUE_10AM = "2026-12-22T08:00:00.000Z"; // Cairo Tuesday 10:00
const SAT_09AM = "2026-12-26T07:00:00.000Z"; // Cairo Saturday 09:00

describe("cairoLocalToIso daylight-saving boundaries", () => {
  it("maps an ordinary Cairo wall time to its UTC instant", () => {
    // Winter: Cairo is UTC+2.
    expect(cairoLocalToIso("2026-12-22", "10:00")).toBe("2026-12-22T08:00:00.000Z");
  });

  it("rejects a non-existent spring-forward wall time", () => {
    // Egypt springs forward at midnight on the last Friday of April (2026-04-24),
    // so wall times 00:00-00:59 that day do not exist.
    expect(cairoLocalToIso("2026-04-24", "00:30")).toBeNull();
  });

  it("rejects a repeated fall-back wall time as ambiguous", () => {
    // Egypt falls back at midnight on the last Thursday of October (2026-10-29),
    // so wall times 23:00-23:59 that day happen twice.
    expect(cairoLocalToIso("2026-10-29", "23:30")).toBeNull();
  });

  it("resolves the fall-back hour that occurs only once (before the shift)", () => {
    // 22:00 on 2026-10-29 is unambiguous (the repeated hour starts at 23:00).
    expect(Number.isFinite(Date.parse(cairoLocalToIso("2026-10-29", "22:00") || ""))).toBe(true);
  });

  it("rejects invalid dates and times", () => {
    expect(cairoLocalToIso("2026-13-01", "10:00")).toBeNull();
    expect(cairoLocalToIso("2026-12-22", "25:00")).toBeNull();
    expect(cairoLocalToIso("22-12-2026", "10:00")).toBeNull();
  });
});

describe("explicitCairoTime labelled examples", () => {
  // Helper: ISO instant for a Cairo wall date+time in winter (UTC+2).
  const iso = (date: string, time: string) => cairoLocalToIso(date, time);

  it("keeps existing behaviour: ISO dates, tomorrow, today, explicit times", () => {
    // Egyptian Arabic — ISO date with explicit clock.
    expect(explicitCairoTime("2026-12-25 الساعة 3 العصر", TUE_10AM)).toBe(iso("2026-12-25", "15:00"));
    // Egyptian Arabic — tomorrow morning.
    expect(explicitCairoTime("بكرة الساعة 10 الصبح", TUE_10AM)).toBe(iso("2026-12-23", "10:00"));
    // Franco-Arabic — "bokra" with 24h time.
    expect(explicitCairoTime("bokra 17:30", TUE_10AM)).toBe(iso("2026-12-23", "17:30"));
    // English — today with am.
    expect(explicitCairoTime("today at 9 am", TUE_10AM)).toBe(iso("2026-12-22", "09:00"));
    // Arabic digits are normalised.
    expect(explicitCairoTime("بكرة الساعة ٤ العصر", TUE_10AM)).toBe(iso("2026-12-23", "16:00"));
  });

  it("resolves day-after-torrow expressions", () => {
    // Egyptian Arabic.
    expect(explicitCairoTime("بعد بكرة الساعة 11 الصبح", TUE_10AM)).toBe(iso("2026-12-24", "11:00"));
    expect(explicitCairoTime("بعد بكره 11 صباحا", TUE_10AM)).toBe(iso("2026-12-24", "11:00"));
    // English.
    expect(explicitCairoTime("day after tomorrow at 11 am", TUE_10AM)).toBe(iso("2026-12-24", "11:00"));
  });

  it("resolves weekday names to the next future occurrence", () => {
    // Tuesday message: "Friday" is the next Friday (2026-12-25).
    expect(explicitCairoTime("الجمعة الساعة 5 العصر", TUE_10AM)).toBe(iso("2026-12-25", "17:00"));
    expect(explicitCairoTime("يوم الجمعة الساعة 5 مساء", TUE_10AM)).toBe(iso("2026-12-25", "17:00"));
    // English weekday.
    expect(explicitCairoTime("thursday at 2 pm", TUE_10AM)).toBe(iso("2026-12-24", "14:00"));
    // Saturday message: "السبت" equals today's weekday → ambiguous → stays a draft.
    expect(explicitCairoTime("السبت الساعة 3", SAT_09AM)).toBeNull();
    // Saturday message: "الأحد" is tomorrow.
    expect(explicitCairoTime("الأحد الساعة 12", SAT_09AM)).toBe(iso("2026-12-27", "12:00"));
  });

  it("resolves numeric day and month forms", () => {
    // D/M with a future date this year.
    expect(explicitCairoTime("25/12 الساعة 4 العصر", TUE_10AM)).toBe(iso("2026-12-25", "16:00"));
    // Day + Arabic month name.
    expect(explicitCairoTime("15 يناير الساعة 11", TUE_10AM)).toBe(iso("2027-01-15", "11:00"));
    // A past D/M rolls to next year.
    expect(explicitCairoTime("3/5 الساعة 10 الصبح", TUE_10AM)).toBe(iso("2027-05-03", "10:00"));
  });

  it("supports ص/م suffixes on the clock time", () => {
    expect(explicitCairoTime("بكرة الساعة 5 م", TUE_10AM)).toBe(iso("2026-12-23", "17:00"));
    expect(explicitCairoTime("بكرة الساعة 9 ص", TUE_10AM)).toBe(iso("2026-12-23", "09:00"));
  });

  it("keeps ambiguous or incomplete expressions as drafts (null)", () => {
    // Date without a time.
    expect(explicitCairoTime("بكرة", TUE_10AM)).toBeNull();
    // Time without a date.
    expect(explicitCairoTime("الساعة 5 العصر", TUE_10AM)).toBeNull();
    // Contradictory meridiem words.
    expect(explicitCairoTime("بكرة الصباح الساعة 5 بالعصر", TUE_10AM)).toBeNull();
    // Bare 12-hour clock without meridiem markers.
    expect(explicitCairoTime("بكرة الساعة 5", TUE_10AM)).toBeNull();
    // Unparseable junk.
    expect(explicitCairoTime("مش فاهم", TUE_10AM)).toBeNull();
  });

  it("rejects quotes from invalid message timestamps", () => {
    expect(explicitCairoTime("بكرة الساعة 5", "not-a-date")).toBeNull();
  });
});
