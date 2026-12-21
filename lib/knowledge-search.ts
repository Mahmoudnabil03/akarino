import type { KnowledgeEntry } from "@/server/db/types";

export function normalizeKnowledgeText(value: string): string {
  return value.normalize("NFKC").toLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/[٠-٩]/g, digit => String(digit.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, digit => String(digit.charCodeAt(0) - 0x6f0)).replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

export function searchKnowledge(entries: KnowledgeEntry[], query: string): KnowledgeEntry[] {
  const terms = normalizeKnowledgeText(query).split(/\s+/).filter(Boolean);
  if (!terms.length) return entries;
  return entries.filter(entry => {
    const text = normalizeKnowledgeText(`${entry.title} ${entry.content}`);
    return terms.every(term => text.includes(term));
  });
}
