import type { RejectionReasonCode } from "@/server/db/types";

/** Structured rejection reasons collected in the review UI (Workstream 4 of the learning loop). */
export const rejectionReasons: RejectionReasonCode[] = ["wrong_price", "wrong_listing", "wrong_tone", "missed_intent", "too_long", "other"];

export const rejectionReasonLabels: Record<RejectionReasonCode, string> = {
  wrong_price: "سعر أو بيانات وحدة غير صحيحة",
  wrong_listing: "وحدة غير صحيحة",
  wrong_tone: "النبرة لا تناسب العميل",
  missed_intent: "تجاهل طلب أو غرض العميل",
  too_long: "الرد طويل أكثر من اللازم",
  other: "سبب آخر",
};
