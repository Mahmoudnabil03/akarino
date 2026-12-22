import type { Lead } from "@/server/db/types";

/** Stable names used in the Meta CRM funnel. */
export const CAPI_STAGE_NAMES: Record<Lead["qualification"], string> = {
  new: "Lead", qualifying: "QualifyingLead", qualified: "QualifiedLead",
  viewing: "ViewingLead", won: "ConvertedLead", lost: "DisqualifiedLead",
};
