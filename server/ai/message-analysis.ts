import "server-only";
import { z } from "zod";
import { cairoTomorrow } from "@/lib/cairo-appointments";
import { modelText, runStructuredModel } from "./workers-model";

const analysisSchema = z.object({
  intent: z.string().max(100),
  suggested_stage: z.enum(["new", "qualifying", "qualified", "viewing", "won", "lost"]).nullable(),
  confidence: z.number().min(0).max(1), evidence: z.string().max(600),
  reply_suggestion: z.string().max(2000), knowledge_ids: z.array(z.number().int().min(1)).max(6),
  appointment: z.object({
    requested: z.boolean(), start_iso: z.string().nullable(), confirmed: z.boolean(),
    kind: z.enum(["office", "viewing"]).nullable(), confirmation_quote: z.string(), time_quote: z.string(),
  }),
});

/** Produce a proposal for one message. The caller decides whether to apply or review it. */
export async function analyzeMessage(input: { message: string; timestamp: string; knowledge: string[] }) {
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
