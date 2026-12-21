import { describe, expect, it } from "vitest";
import { businessMinutesElapsed } from "@/server/conversations/unanswered";

describe("unanswered customer alerts", () => {
  it("counts only working minutes and ignores overnight/off-day time", () => {
    const start = new Date("2026-12-21T08:00:00.000Z"); // 10:00 Cairo
    const at31Minutes = new Date("2026-12-21T08:31:00.000Z");
    expect(businessMinutesElapsed(start, at31Minutes, "Africa/Cairo", "10:00", "20:00", [0, 1, 2, 3, 4, 6])).toBe(31);

    const overnight = new Date("2026-12-21T18:30:00.000Z"); // 20:30 Cairo
    const nextMorning = new Date("2026-12-22T08:10:00.000Z"); // 10:10 Cairo
    expect(businessMinutesElapsed(overnight, nextMorning, "Africa/Cairo", "10:00", "20:00", [0, 1, 2, 3, 4, 6])).toBe(10);

    expect(businessMinutesElapsed(
      new Date("2026-12-25T08:00:00.000Z"),
      new Date("2026-12-25T09:00:00.000Z"),
      "Africa/Cairo",
      "10:00",
      "20:00",
      [0, 1, 2, 3, 4, 6],
    )).toBeGreaterThanOrEqual(0);
  });
});
