import type { Lead, Message } from "@/server/db/types";

export const leadLabelNames = {
  buying: "طلب شراء",
  renting: "طلب إيجار",
  viewing: "طلب معاينة",
  price: "استفسار عن السعر",
  followup: "تحتاج متابعة",
} as const;
export type LeadLabel = keyof typeof leadLabelNames;
export type LabelDecision = "confirmed" | "dismissed";
export interface LabelSuggestion { label: LeadLabel; reason: string; reasonEn?: string; confidence: number }

export function visibleLeadLabels(suggestions: LabelSuggestion[], decisions: Partial<Record<LeadLabel, LabelDecision>>): LeadLabel[] {
  return (Object.keys(leadLabelNames) as LeadLabel[]).filter(label =>
    decisions[label] === "confirmed" || (decisions[label] !== "dismissed" && suggestions.some(item => item.label === label)));
}

const rules: Array<[LeadLabel, RegExp, string]> = [
  ["buying", /\b(buy|buying|purchase|purchasing)\b|أشتري|اشتري|شراء|للبيع|عايز اشتري|عاوز اشتري/i, "ذكر العميل طلب الشراء."],
  ["renting", /\b(rent|renting|rental|lease|leasing)\b|للإيجار|للايجار|إيجار|ايجار|استأجر|أستأجر/i, "ذكر العميل طلب الإيجار."],
  ["viewing", /\b(viewing|view it|see the property|tour|visit the property)\b|معاينة|أعاين|اعاين/i, "طلب العميل معاينة الوحدة."],
  ["price", /\b(price|pricing|how much|cost)\b|بكام|كام السعر|السعر|سعرها/i, "سأل العميل عن السعر."],
  ["followup", /\b(follow up|follow-up|call me back|contact me later)\b|تابع معايا|كلمني بعد|اتصل بيا بعد/i, "طلب العميل متابعة لاحقًا."],
];

export function suggestLeadLabels(texts: string[], lead: Pick<Partial<Lead>, "intent">): LabelSuggestion[] {
  const found = new Set<LeadLabel>();
  const uncertain = new Set<LeadLabel>();
  for (const text of texts) {
    for (const [label, pattern] of rules) {
      if (!pattern.test(text)) continue;
      found.add(label);
      if (/\b(not|never|don't|dont|no longer|maybe|or)\b|مش |مش عايز|مش عاوز|يمكن|أو |او /i.test(text)) uncertain.add(label);
    }
  }
  if (found.has("buying") && found.has("renting")) {
    uncertain.add("buying"); uncertain.add("renting");
  }
  if (!found.has("buying") && !found.has("renting")) {
    if (lead.intent === "sale") found.add("buying");
    if (lead.intent === "rent") found.add("renting");
  } else if ((lead.intent === "sale" && found.has("renting")) || (lead.intent === "rent" && found.has("buying"))) {
    uncertain.add("buying"); uncertain.add("renting");
  }
  return rules.filter(([label]) => found.has(label) && !uncertain.has(label)).map(([label, , reason]) => ({
    label, reason: texts.some(text => rules.find(rule => rule[0] === label)![1].test(text)) ? reason : "نوع الطلب مسجل في ملف العميل.", confidence: 0.8,
  }));
}

export function leadSuggestions(lead: Lead, messages: Message[]): LabelSuggestion[] {
  return suggestLeadLabels(messages.filter(message => message.conversationId === lead.conversationId && message.direction === "incoming" && message.kind === "text").map(message => message.text), lead);
}
