import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { cairoLocalToIso, cairoTomorrow, appointmentDecision } from "@/lib/cairo-appointments";
import { decideStageProposal } from "@/lib/lead-stage-decisions";
import { normalizeKnowledgeText, relevantKnowledge, searchKnowledge } from "@/lib/knowledge-search";
import type { KnowledgeEntry } from "@/server/db/types";
import { runStructuredModel } from "@/server/ai/workers-model";

vi.mock("server-only", () => ({}));

describe("Cairo appointments", () => {
  it("uses seasonal offsets and the Cairo date for tomorrow", () => {
    expect(cairoLocalToIso("2026-01-12", "15:00")).toBe("2026-01-12T13:00:00.000Z");
    expect(cairoLocalToIso("2026-07-12", "15:00")).toBe("2026-07-12T12:00:00.000Z");
    expect(cairoTomorrow("2026-07-12T22:00:00Z")).toBe("2026-07-14");
    expect(cairoLocalToIso("2026-02-30", "15:00")).toBeNull();
  });
  it("requires a confirmed time and an assigned agent", () => {
    expect(appointmentDecision({ requested: true, confirmed: true, date: "2026-07-12", time: "15:00" }).kind).toBe("notify_admin");
    expect(appointmentDecision({ requested: true, confirmed: false, assignedAgent: "agent" }).kind).toBe("draft");
    expect(appointmentDecision({ requested: true, confirmed: true, assignedAgent: "agent", date: "2026-07-12", time: "15:00" })).toEqual({ kind: "book", start: "2026-07-12T12:00:00.000Z" });
  });
});

describe("stage proposals", () => {
  const base = { current: "qualifying" as const, proposed: "qualified" as const, confidence: 0.9, evidence: "ميزانيتي ٥ مليون", message: "ميزانيتي ٥ مليون وعايز في التجمع", messageAt: "2026-07-12T10:00:00Z" };
  it("uses evidence, confidence, transition and manual-change time", () => {
    expect(decideStageProposal(base)).toBe("apply");
    expect(decideStageProposal({ ...base, confidence: 0.8 })).toBe("suggest");
    expect(decideStageProposal({ ...base, evidence: "different" })).toBe("suggest");
    expect(decideStageProposal({ ...base, proposed: "won" })).toBe("suggest");
    expect(decideStageProposal({ ...base, lastManualChangeAt: "2026-07-13T10:00:00Z" })).toBe("none");
  });
});

describe("knowledge search", () => {
  it("matches Arabic variants and digits alongside English", () => {
    const entries = [{ title: "أكتوبر October", content: "مساحة ١٢٠ متر" }] as KnowledgeEntry[];
    expect(normalizeKnowledgeText("أكتوبر ١٢٠")).toBe("اكتوبر 120");
    expect(searchKnowledge(entries, "اكتوبر 120")).toHaveLength(1);
    expect(searchKnowledge(entries, "october")).toHaveLength(1);
  });
  it("retrieves only relevant approved, unexpired entries", () => {
    const entries = [
      { id: "a", title: "October", content: "October launch", status: "approved", updatedAt: "2026-01-01" },
      { id: "b", title: "October", content: "Expired", status: "approved", expiresAt: "2025-01-01", updatedAt: "2025-01-01" },
      { id: "c", title: "October", content: "Draft", status: "proposed", updatedAt: "2026-01-01" },
    ] as KnowledgeEntry[];
    expect(relevantKnowledge(entries, "October", "2026-07-01").map(entry => entry.id)).toEqual(["a"]);
  });
});

describe("structured model", () => {
  it("retries invalid output once and returns validated data", async () => {
    const run = vi.fn().mockResolvedValueOnce({ response: "invalid" }).mockResolvedValueOnce({ response: { value: "ok" } });
    expect(await runStructuredModel({ schema: z.object({ value: z.string() }), instruction: "Return value", data: {}, runtime: { ai: { run } } })).toEqual({ value: "ok" });
    expect(run).toHaveBeenCalledTimes(2);
  });
  it("returns no result when the model fails", async () => {
    const run = vi.fn().mockRejectedValue(new Error("Unavailable"));
    expect(await runStructuredModel({ schema: z.object({ value: z.string() }), instruction: "Return value", data: {}, runtime: { ai: { run } } })).toBeNull();
    expect(run).toHaveBeenCalledTimes(2);
  });
  it("reads chat-completion content and disables Gemma reasoning", async () => {
    const run = vi.fn().mockResolvedValue({
      choices: [{ message: { content: "```json\n{\"value\":\"ok\"}\n```", reasoning_content: "thinking" } }],
    });
    expect(await runStructuredModel({
      schema: z.object({ value: z.string() }), instruction: "Return value", data: {},
      runtime: { ai: { run }, model: "@cf/google/gemma-4-26b-a4b-it" },
    })).toEqual({ value: "ok" });
    expect(run).toHaveBeenCalledWith("@cf/google/gemma-4-26b-a4b-it", expect.objectContaining({
      chat_template_kwargs: { enable_thinking: false },
      response_format: expect.objectContaining({ type: "json_schema" }),
    }));
  });
});
