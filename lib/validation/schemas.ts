import { z } from "zod";

export const listingInputSchema = z.object({
  externalId: z.string().trim().min(1).max(60),
  type: z.enum(["rent", "sale"]),
  title: z.string().trim().min(3).max(180),
  description: z.string().trim().max(4000).default(""),
  status: z.enum(["draft", "available", "reserved", "rented", "sold", "inactive"]).default("available"),
  price: z.coerce.number().nonnegative().max(1_000_000_000_000),
  paymentFrequency: z.enum(["monthly", "quarterly", "yearly"]).optional(),
  deposit: z.coerce.number().nonnegative().optional(),
  minimumLeaseMonths: z.coerce.number().int().positive().max(120).optional(),
  downPayment: z.coerce.number().nonnegative().optional(),
  installmentsAvailable: z.coerce.boolean().optional(),
  installmentMonths: z.coerce.number().int().positive().max(600).optional(),
  city: z.string().trim().min(1).max(100),
  neighborhood: z.string().trim().min(1).max(140),
  bedrooms: z.coerce.number().int().min(0).max(50),
  bathrooms: z.coerce.number().int().min(0).max(50),
  area: z.coerce.number().positive().max(100_000),
  floor: z.coerce.number().int().min(-5).max(200).optional(),
  furnished: z.coerce.boolean().default(false),
  parking: z.coerce.boolean().default(false),
  amenities: z.array(z.string().max(100)).max(50).default([]),
  images: z.array(z.string().url().max(2048)).max(20).default([]),
});

export const messageAnalysisSchema = z.object({
  suggested_stage: z.enum(["new", "qualifying", "qualified", "viewing", "won", "lost"]).nullable(),
  evidence: z.string().max(600),
  confidence: z.number().min(0).max(1),
  appointment: z.object({
    requested: z.boolean(), start_iso: z.string().nullable(), confirmed: z.boolean(),
    kind: z.enum(["office", "viewing"]).nullable(), confirmation_quote: z.string(), time_quote: z.string(),
  }),
});

export type MessageAnalysis = z.infer<typeof messageAnalysisSchema>;

export const agentOutputSchema = z.object({
  language: z.literal("ar-EG"),
  intent: z.enum(["PROPERTY_SEARCH", "PRICE_QUESTION", "PRICE_NEGOTIATION", "GENERAL_QUESTION", "INITIAL_QUALIFICATION", "APPOINTMENT", "HUMAN_REQUEST", "CONTRACT_OR_PAYMENT", "COMPLAINT", "NO_MATCH"]),
  reply_text: z.string().trim().min(1).max(4000),
  listing_ids: z.array(z.string()).max(3),
  knowledge_refs: z.array(z.number().int().min(1)).max(6).optional(),
  lead_updates: z.object({
    intent: z.enum(["rent", "sale"]).optional(), budgetMin: z.number().nonnegative().optional(), budgetMax: z.number().nonnegative().optional(),
    preferredAreas: z.array(z.string()).max(10).optional(), bedrooms: z.number().int().min(0).max(50).optional(), timing: z.string().max(200).optional(),
  }),
  proposed_action: z.enum(["NONE", "PROPOSE_APPOINTMENT", "HUMAN_HANDOFF"]),
  confidence: z.number().min(0).max(1),
  requires_human: z.boolean(),
  reason_codes: z.array(z.enum(["PRICE_NEGOTIATION", "LOW_CONFIDENCE", "CUSTOMER_REQUESTED_HUMAN", "APPOINTMENT_CONFIRMATION", "PUBLIC_COMMENT_PRIVACY", "CONTRACT_OR_PAYMENT", "INVENTORY_UNCERTAINTY"])),
  // Optional structured analysis produced in the same model call as the reply. A missing or
  // malformed analysis must never discard a valid reply; automation treats it as unavailable
  // (skipped/failed) and the standalone analyzer can retry it later.
  analysis: messageAnalysisSchema.optional().catch(undefined),
});

export type AgentOutput = z.infer<typeof agentOutputSchema>;

export const appointmentInputSchema = z.object({
  contactId: z.string().min(1), conversationId: z.string().optional(), listingId: z.string().min(1), agentId: z.string().min(1),
  start: z.string().datetime(), end: z.string().datetime(), notes: z.string().max(2000).optional(),
}).refine((value) => new Date(value.end) > new Date(value.start), { message: "وقت النهاية يجب أن يكون بعد وقت البداية." });

export const simulatorInputSchema = z.object({
  conversationId: z.string().optional(), name: z.string().trim().min(2).max(100).optional(), text: z.string().trim().min(1).max(4000),
  type: z.enum(["private", "comment"]).default("private"),
});
