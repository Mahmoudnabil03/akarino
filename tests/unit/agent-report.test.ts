import { describe, expect, it } from "vitest";
import { buildAgentReport } from "@/server/analytics/agent-report";
import { createSeedState } from "@/server/db/seed";

describe("agent report", () => {
  it("reports assigned leads, first response, viewings, and won deals per agent", () => {
    const state = createSeedState();
    const report = buildAgentReport(state);
    const y = report.find((row) => row.agentId === "user-youssef")!;
    expect(y.assignedLeads).toBeGreaterThan(0);
    expect(y.viewings).toBeGreaterThanOrEqual(0);
    expect(y.wonDeals).toBeGreaterThanOrEqual(0);
    expect(y.medianFirstResponseMinutes).toBeGreaterThanOrEqual(0);
  });
});
