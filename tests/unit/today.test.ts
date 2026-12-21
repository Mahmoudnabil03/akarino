import { describe, expect, it } from "vitest";
import { dateKeyInTimeZone, greetingForDate } from "@/lib/utils";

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
});
