import { describe, expect, it } from "vitest";
import { explicitCairoTime } from "@/lib/cairo-appointments";
import { decideStageProposal } from "@/lib/lead-stage-decisions";

const timestamp = "2026-07-12T10:00:00Z";
// Human-labelled proposals exercise the deterministic rules independently of live inference.
const cases = [
  { text: "عايز أعرف تفاصيل المشروع", current: "new", stage: "qualifying", decision: "apply", time: null },
  { text: "ميزانيتي ٥ مليون والمنطقة التجمع", current: "qualifying", stage: "qualified", decision: "apply", time: null },
  { text: "تمام بكرة الساعة ٣ العصر في المكتب", current: "qualified", stage: "viewing", decision: "apply", time: "2026-07-13T12:00:00.000Z" },
  { text: "tamam bokra sa3a 4 pm office", current: "qualified", stage: "viewing", decision: "apply", time: "2026-07-13T13:00:00.000Z" },
  { text: "ممكن أجي بكرة الساعة ٣؟", current: "qualified", stage: "viewing", decision: "suggest", time: null },
  { text: "عايز أحجز ودفعت؟", current: "viewing", stage: "won", decision: "suggest", time: null },
  { text: "مش مهتم دلوقتي", current: "viewing", stage: "lost", decision: "suggest", time: null },
  { text: "Can we meet tomorrow at 10 am?", current: "qualified", stage: "viewing", decision: "apply", time: "2026-07-13T07:00:00.000Z" },
  { text: "النهارده الساعة ١٥:٣٠ في المكتب تمام", current: "qualified", stage: "viewing", decision: "apply", time: "2026-07-12T12:30:00.000Z" },
  { text: "بكام المقدم يا فندم؟", current: "new", stage: "qualifying", decision: "suggest", time: null },
] as const;

describe("Egyptian and mixed-language proposal rules", () => {
  for (const item of cases) it(item.text, () => {
    expect(explicitCairoTime(item.text, timestamp)).toBe(item.time);
    expect(decideStageProposal({ current: item.current, proposed: item.stage, confidence: item.decision === "suggest" && item.stage === "viewing" || item.text.includes("بكام") ? 0.7 : 0.9,
      evidence: item.text, message: item.text, messageAt: timestamp })).toBe(item.decision);
  });
});
