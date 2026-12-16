import { describe, expect, it } from "vitest";
import { appointmentsOverlap, findAppointmentConflict, validateAppointmentWindow } from "@/server/calendar/conflicts";
import { createSeedState } from "@/server/db/seed";

const state = createSeedState();
const start = new Date(Date.now() + 86400000); start.setHours(12, 0, 0, 0);
const end = new Date(start.getTime() + 45 * 60000);

describe("calendar conflict protection", () => {
  it("detects partial overlap and touching boundaries", () => {
    expect(appointmentsOverlap(start, end, new Date(start.getTime() + 30 * 60000), new Date(start.getTime() + 60 * 60000))).toBe(true);
    expect(appointmentsOverlap(start, end, end, new Date(end.getTime() + 30 * 60000))).toBe(false);
  });
  it("blocks the same agent even for a different listing", () => {
    const existing = { ...state.appointments[1], start: start.toISOString(), end: end.toISOString(), status: "confirmed" as const };
    expect(findAppointmentConflict([existing], { agentId: existing.agentId, listingId: "another", start: start.toISOString(), end: end.toISOString(), status: "confirmed" })?.id).toBe(existing.id);
  });
  it("blocks the same unit for a different agent", () => {
    const existing = { ...state.appointments[1], start: start.toISOString(), end: end.toISOString(), status: "confirmed" as const };
    expect(findAppointmentConflict([existing], { agentId: "another", listingId: existing.listingId, start: start.toISOString(), end: end.toISOString(), status: "confirmed" })?.id).toBe(existing.id);
  });
  it("allows cancelled conflicts and different resources", () => {
    const existing = { ...state.appointments[1], start: start.toISOString(), end: end.toISOString(), status: "cancelled" as const };
    expect(findAppointmentConflict([existing], { agentId: existing.agentId, listingId: existing.listingId, start: start.toISOString(), end: end.toISOString(), status: "confirmed" })).toBeUndefined();
    const confirmed = { ...existing, status: "confirmed" as const };
    expect(findAppointmentConflict([confirmed], { agentId: "other", listingId: "other", start: start.toISOString(), end: end.toISOString(), status: "confirmed" })).toBeUndefined();
  });
  it("validates duration and chronological order", () => {
    expect(() => validateAppointmentWindow(start.toISOString(), end.toISOString())).not.toThrow();
    expect(() => validateAppointmentWindow(end.toISOString(), start.toISOString())).toThrow();
    expect(() => validateAppointmentWindow(start.toISOString(), new Date(start.getTime() + 5 * 60000).toISOString())).toThrow();
  });
});
