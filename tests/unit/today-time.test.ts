import { describe, expect, it } from "vitest";
import { getOfficeDay, isSameOfficeDay } from "@/lib/office-time";

describe("office day", () => {
  it("uses Cairo midnight even when UTC is still on the previous day", () => {
    const now = new Date("2026-01-10T22:15:00Z");
    expect(getOfficeDay(now, "Africa/Cairo")).toEqual({ dateKey: "2026-01-11", period: "morning" });
    expect(isSameOfficeDay("2026-01-10T22:30:00Z", now, "Africa/Cairo")).toBe(true);
    expect(isSameOfficeDay("2026-01-10T21:59:00Z", now, "Africa/Cairo")).toBe(false);
  });

  it("uses the office hour for the greeting", () => {
    expect(getOfficeDay(new Date("2026-01-11T16:00:00Z"), "Africa/Cairo").period).toBe("evening");
  });
});
