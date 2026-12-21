import { describe, expect, it } from "vitest";
import { dateKeyInTimeZone, followUpStatus, greetingForDate } from "@/lib/utils";

describe("Today timezone helpers", () => {
  it("computes greeting and today after Cairo midnight", () => {
    const justAfterMidnight = new Date("2026-12-20T22:30:00.000Z");
    expect(dateKeyInTimeZone(justAfterMidnight, "Africa/Cairo")).toBe("2026-12-21");
    expect(greetingForDate(justAfterMidnight, "Africa/Cairo")).toBe("صباح الخير");
  });

  it("uses evening greeting in Cairo evening", () => {
    const evening = new Date("2026-12-20T18:30:00.000Z");
    expect(greetingForDate(evening, "Africa/Cairo")).toBe("مساء الخير");
  });

  it("marks follow-ups due and overdue", () => {
    expect(followUpStatus("2026-12-21T09:00:00.000Z", new Date("2026-12-21T10:00:00.000Z"))).toBe("overdue");
    expect(followUpStatus("2026-12-21T10:30:00.000Z", new Date("2026-12-21T10:00:00.000Z"))).toBe("due");
    expect(followUpStatus(undefined, new Date("2026-12-21T10:00:00.000Z"))).toBe("none");
  });
});
