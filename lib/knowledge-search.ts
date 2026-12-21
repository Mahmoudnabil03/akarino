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
    const text = normalizeKnowledgeText(`${entry.title} ${entry.content} ${entry.launch ? Object.values(entry.launch).join(" ") : ""}`);
    return terms.every(term => text.includes(term));
  });
}

/** Select relevant, approved knowledge for a single customer message. */
export function relevantKnowledge(entries: KnowledgeEntry[], message: string, asOf: string, limit = 6): KnowledgeEntry[] {
  const words = [...new Set(normalizeKnowledgeText(message).split(/\s+/).filter(word => word.length >= 3))];
  return entries.filter(entry => entry.status === "approved" && (!entry.expiresAt || Date.parse(entry.expiresAt) > Date.parse(asOf)))
    .map(entry => {
      const title = normalizeKnowledgeText(entry.title); const content = normalizeKnowledgeText(entry.content);
      const score = words.reduce((sum, word) => sum + (title.includes(word) ? 3 : content.includes(word) ? 1 : 0), 0);
      return { entry, score };
    }).filter(item => item.score > 0).sort((a, b) => b.score - a.score || b.entry.updatedAt.localeCompare(a.entry.updatedAt))
    .slice(0, limit).map(item => item.entry);
}
