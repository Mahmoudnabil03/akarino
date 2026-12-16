import { describe, expect, it } from "vitest";
import { agentOutputSchema } from "@/lib/validation/schemas";
import { runEvaluationSuite } from "@/server/ai/evaluations/scenarios";
import { createSeedState } from "@/server/db/seed";

describe("structured output and evaluation gate", () => {
  it("rejects malformed AI output", () => {
    expect(agentOutputSchema.safeParse({ language: "en", intent: "PROPERTY_SEARCH" }).success).toBe(false);
  });
  it("passes the deterministic guardrail suite", () => {
    const state = createSeedState(); const results = runEvaluationSuite(state.listings, state.organization);
    expect(results).toHaveLength(11); expect(results.every((result) => result.passed)).toBe(true);
  });
});
