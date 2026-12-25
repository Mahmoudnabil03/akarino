import "server-only";
import { EMBEDDING_MODEL, embedTexts } from "./workers-model";
import type { KnowledgeEntry } from "@/server/db/types";

/** Non-cryptographic 32-bit FNV-1a hash used to detect stale embeddings after content edits. */
export function contentHash(value: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

export function knowledgeContentHash(entry: Pick<KnowledgeEntry, "title" | "content">): string {
  return contentHash(`${entry.title}\n${entry.content}`);
}

/** True when a stored embedding matches the current content and the model that produced it. */
export function hasFreshEmbedding(entry: KnowledgeEntry): boolean {
  return Boolean(
    entry.embedding?.length
    && entry.embeddingModel === EMBEDDING_MODEL
    && entry.contentHash === knowledgeContentHash(entry),
  );
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const length = Math.min(a.length, b.length);
  if (!length) return 0;
  let dot = 0; let normA = 0; let normB = 0;
  for (let index = 0; index < length; index += 1) {
    dot += a[index] * b[index];
    normA += a[index] * a[index];
    normB += b[index] * b[index];
  }
  if (!normA || !normB) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

/** Compute (or refresh) the embedding for one knowledge entry. Null when the model is unavailable. */
export async function embedKnowledgeEntry(entry: Pick<KnowledgeEntry, "title" | "content">): Promise<{ embedding: number[]; embeddingModel: string; contentHash: string } | null> {
  const vectors = await embedTexts([`${entry.title}\n${entry.content}`.slice(0, 2000)]);
  const vector = vectors?.[0];
  if (!vector?.length) return null;
  return { embedding: vector, embeddingModel: EMBEDDING_MODEL, contentHash: knowledgeContentHash(entry) };
}

const BACKFILL_BATCH_LIMIT = 50;

/**
 * Best-effort embedding backfill for approved, unexpired knowledge missing a fresh embedding.
 * Used by the scheduled internal job; safe to run repeatedly (idempotent, bounded batch).
 * Returns the number of entries embedded.
 */
export async function backfillKnowledgeEmbeddings(): Promise<number> {
  const { readStore, transact } = await import("@/server/db/repository");
  const store = await readStore();
  const nowIso = new Date().toISOString();
  const targets = store.knowledge
    .filter((entry) => entry.status === "approved" && (!entry.expiresAt || Date.parse(entry.expiresAt) > Date.parse(nowIso)) && !hasFreshEmbedding(entry))
    .slice(0, BACKFILL_BATCH_LIMIT);
  let embedded = 0;
  for (const entry of targets) {
    const computed = await embedKnowledgeEntry(entry);
    if (!computed) continue;
    await transact((current) => {
      const target = current.knowledge.find((item) => item.id === entry.id);
      if (!target || target.content !== entry.content || target.title !== entry.title) return;
      target.embedding = computed.embedding;
      target.embeddingModel = computed.embeddingModel;
      target.contentHash = computed.contentHash;
    });
    embedded += 1;
  }
  return embedded;
}
