import type { Lead } from "@/server/db/types";

type Stage = Lead["qualification"];
export const allowedStageTransitions: Record<Stage, readonly Stage[]> = {
  new: ["qualifying"], qualifying: ["qualified"], qualified: ["viewing"],
  viewing: ["qualified", "won", "lost"], won: [], lost: [],
};

/** Classify a proposal without changing the lead. Terminal stages require review. */
export function decideStageProposal(input: {
  current: Stage; proposed: Stage | null; confidence: number; evidence: string;
  message: string; messageAt: string; lastManualChangeAt?: string;
}): "none" | "suggest" | "apply" {
  if (!input.proposed || input.proposed === input.current) return "none";
  if (!Number.isFinite(Date.parse(input.messageAt)) || (input.lastManualChangeAt && !Number.isFinite(Date.parse(input.lastManualChangeAt)))) return "suggest";
  if (input.lastManualChangeAt && Date.parse(input.messageAt) <= Date.parse(input.lastManualChangeAt)) return "none";
  if (input.proposed === "won" || input.proposed === "lost" || !allowedStageTransitions[input.current].includes(input.proposed)) return "suggest";
  if (!Number.isFinite(input.confidence) || input.confidence < 0.85 || input.confidence > 1 || !input.evidence.trim() || !input.message.includes(input.evidence)) return "suggest";
  return "apply";
}
