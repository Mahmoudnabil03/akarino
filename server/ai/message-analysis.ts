import "server-only";
import { z } from "zod";
import { cairoTomorrow } from "@/lib/cairo-appointments";
import { messageAnalysisSchema, type MessageAnalysis } from "@/lib/validation/schemas";
import { modelText, runStructuredModel } from "./workers-model";

const analysisSchema = messageAnalysisSchema.extend({
  intent: z.string().max(100),
  confidence: z.number().min(0).max(1),
  reply_suggestion: z.string().max(2000),
  knowledge_ids: z.array(z.number().int().min(1)).max(6),
});

export type StandaloneMessageAnalysis = z.infer<typeof analysisSchema>;

/** Produce a standalone analysis for one message. Used to retry failed or skipped automation. */
export async function analyzeMessage(input: { message: string; timestamp: string; knowledge: string[] }): Promise<StandaloneMessageAnalysis | null> {
  const message = modelText(input.message);
  const knowledge = input.knowledge.slice(0, 6).map(item => modelText(item, 1000));
  const result = await runStructuredModel({
    schema: analysisSchema,
    instruction: "Analyze this Egyptian Arabic, Franco-Arabic, English or mixed real-estate message. Return an exact evidence quote from the message. Draft a reply in the customer's language using only supplied knowledge. Reference knowledge by its one-based position. Never invent prices, dates, fees or availability. Resolve relative dates using the supplied Cairo date. Set appointment confirmed only for an explicit customer confirmation and start_iso only for an explicit date and time with timezone. Identify office versus property viewing when explicit. Copy exact confirmation_quote and time_quote from the message, or use empty strings.",
    data: { message, timestamp: input.timestamp, cairoTomorrow: cairoTomorrow(input.timestamp), knowledge },
  });
  if (!result) return null;
  return {
    ...result,
    evidence: result.evidence && message.includes(result.evidence) ? result.evidence : "",
    knowledge_ids: result.knowledge_ids.filter(reference => reference <= knowledge.length),
  };
}

/** Keep only the automation-relevant fields and drop evidence that is not an exact quote. */
export function normalizeAnalysis(analysis: MessageAnalysis, message: string): MessageAnalysis {
  return {
    suggested_stage: analysis.suggested_stage,
    evidence: analysis.evidence && message.includes(analysis.evidence) ? analysis.evidence : "",
    confidence: analysis.confidence,
    appointment: { ...analysis.appointment },
  };
}
