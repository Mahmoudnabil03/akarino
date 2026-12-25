import "server-only";
import { env } from "@/lib/env";
import { keywordKnowledgeScore } from "@/lib/knowledge-search";
import type { AgentVersion, KnowledgeEntry, Lead, Message, StoreData } from "@/server/db/types";
import { modelText } from "./workers-model";
import { cosineSimilarity, hasFreshEmbedding } from "./embeddings";

// Shared prompt budgets. Everything user- or conversation-derived is bounded before it
// reaches the model; customer text is always passed as data, never inside instructions.
export const PLAYBOOK_CHAR_LIMIT = 4000;
export const HISTORY_MESSAGE_LIMIT = 12;
export const HISTORY_CHAR_LIMIT = 3000;
export const KNOWLEDGE_LIMIT = 6;
/** Minimum semantic similarity for a paraphrase hit when embeddings are available. */
export const SEMANTIC_THRESHOLD = 0.3;

export interface ConversationHistoryItem {
  role: "customer" | "sales";
  text: string;
  at: string;
}

export interface ReplyContext {
  playbook?: string;
  playbookSource: "agent_version" | "organization";
  knowledge: KnowledgeEntry[];
  history: ConversationHistoryItem[];
  versionId?: string;
}

/** Injectable embedding function so retrieval stays testable without a Workers AI binding. */
export type Embedder = (texts: string[]) => Promise<number[][] | null>;

export function resolveActiveAgentVersion(store: Pick<StoreData, "agentVersions">): AgentVersion | undefined {
  return store.agentVersions.find((item) => item.status === "active");
}

/**
 * Recent conversation history for one source message: text messages only (internal notes and
 * system events never reach the model), chronological, redacted, and bounded by count and
 * characters from the most recent end. The source message itself is excluded — the caller
 * passes it separately as the latest customer message.
 */
export function buildHistory(
  messages: Message[],
  conversationId: string,
  source: Message,
  options?: { limit?: number; charLimit?: number },
): ConversationHistoryItem[] {
  const limit = options?.limit ?? HISTORY_MESSAGE_LIMIT;
  const charLimit = options?.charLimit ?? HISTORY_CHAR_LIMIT;
  const sourceTime = Date.parse(source.createdAt);
  const prior = messages
    .filter((item) => item.conversationId === conversationId && item.kind === "text" && item.id !== source.id
      && Number.isFinite(Date.parse(item.createdAt)) && Date.parse(item.createdAt) <= sourceTime)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .slice(-limit);
  const items = prior.map((item) => ({
    role: item.direction === "incoming" ? "customer" as const : "sales" as const,
    text: modelText(item.text, 600),
    at: item.createdAt,
  }));
  let total = 0;
  const kept: ConversationHistoryItem[] = [];
  for (let index = items.length - 1; index >= 0; index -= 1) {
    total += items[index].text.length;
    if (total > charLimit) break;
    kept.unshift(items[index]);
  }
  return kept;
}

/**
 * Hybrid knowledge ranking: approved + unexpired entries only, scoped to the active agent
 * version's snapshot when one exists (falling back to all approved knowledge). Combines the
 * keyword score with semantic similarity when embeddings are available; any embedding failure
 * falls back to keyword retrieval so draft creation is never blocked.
 */
export async function rankKnowledge(
  store: Pick<StoreData, "knowledge">,
  query: string,
  asOf: string,
  options: { version?: AgentVersion; limit?: number; embed?: Embedder } = {},
): Promise<KnowledgeEntry[]> {
  const limit = options.limit ?? KNOWLEDGE_LIMIT;
  const asOfTime = Date.parse(asOf);
  const usable = (entry: KnowledgeEntry) => entry.status === "approved" && (!entry.expiresAt || Date.parse(entry.expiresAt) > asOfTime);
  let candidates = store.knowledge.filter(usable);
  if (options.version?.knowledgeIds.length) {
    const scoped = options.version.knowledgeIds
      .map((knowledgeId) => store.knowledge.find((item) => item.id === knowledgeId))
      .filter((item): item is KnowledgeEntry => Boolean(item) && usable(item!));
    // Only knowledge IDs inside the active version are ever sent to the model.
    candidates = scoped.length ? scoped : candidates;
  }
  if (!candidates.length) return [];

  const keywordScored = candidates
    .map((entry) => ({ entry, keyword: keywordKnowledgeScore(entry, query) }))
    .filter((item) => item.keyword > 0)
    .sort((a, b) => b.keyword - a.keyword || b.entry.updatedAt.localeCompare(a.entry.updatedAt))
    .slice(0, limit);
  if (!env.aiSemanticRetrieval || !options.embed) {
    // No embedder (or flag off): preserve the established keyword behaviour exactly.
    if (keywordScored.length) return keywordScored.map((item) => item.entry);
    return options.version?.knowledgeIds.length ? candidates.slice(0, limit) : [];
  }

  let queryVector: number[] | null = null;
  try {
    queryVector = (await options.embed([query]))?.[0] ?? null;
  } catch {
    queryVector = null;
  }
  if (!queryVector) return keywordScored.length ? keywordScored.map((item) => item.entry) : (options.version?.knowledgeIds.length ? candidates.slice(0, limit) : []);

  const hybrid = candidates
    .map((entry) => {
      const keyword = keywordKnowledgeScore(entry, query);
      let semantic = 0;
      if (hasFreshEmbedding(entry)) {
        try { semantic = Math.max(0, cosineSimilarity(queryVector, entry.embedding!)); } catch { semantic = 0; }
      }
      return { entry, keyword, semantic, score: keyword + semantic * 4 };
    })
    .filter((item) => item.score > 0 && (item.semantic >= SEMANTIC_THRESHOLD || item.keyword > 0))
    .sort((a, b) => b.score - a.score || b.semantic - a.semantic || b.entry.updatedAt.localeCompare(a.entry.updatedAt))
    .slice(0, limit);
  return hybrid.length ? hybrid.map((item) => item.entry) : (keywordScored.length ? keywordScored.map((item) => item.entry) : []);
}

/**
 * Build the full grounded context for one reply: active-version playbook (organization
 * playbook as fallback), version-scoped knowledge, and bounded redacted history.
 * Used by draft generation and the AI Studio test agent so both see production context.
 */
export async function buildReplyContext(
  store: StoreData,
  input: { conversationId: string; sourceMessage: Message; lead?: Lead; embed?: Embedder },
): Promise<ReplyContext> {
  const version = resolveActiveAgentVersion(store);
  const rawPlaybook = (version?.playbook?.trim() || store.organization.playbook || "").trim();
  const playbook = rawPlaybook ? rawPlaybook.slice(0, PLAYBOOK_CHAR_LIMIT) : undefined;
  const playbookSource: ReplyContext["playbookSource"] = version?.playbook?.trim() ? "agent_version" : "organization";
  const [knowledge, history] = await Promise.all([
    rankKnowledge(store, input.sourceMessage.text, input.sourceMessage.createdAt, { version, embed: input.embed }),
    Promise.resolve(buildHistory(store.messages, input.conversationId, input.sourceMessage)),
  ]);
  return { playbook, playbookSource, knowledge, history, versionId: version?.id };
}
