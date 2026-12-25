import { describe, expect, it } from "vitest";
import { rankKnowledge } from "@/server/ai/context";
import { knowledgeContentHash } from "@/server/ai/embeddings";
import { EMBEDDING_MODEL } from "@/server/ai/workers-model";
import type { AgentVersion, KnowledgeEntry } from "@/server/db/types";

function base(partial: Partial<KnowledgeEntry> & Pick<KnowledgeEntry, "id" | "title" | "content" | "status">): KnowledgeEntry {
  return {
    organizationId: "org-akarino", kind: "faq", createdBy: "user-ahmed",
    createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", ...partial,
  } as KnowledgeEntry;
}

/** An entry with a fresh embedding produced by the current embedding model. */
function embedded(partial: Partial<KnowledgeEntry> & Pick<KnowledgeEntry, "id" | "title" | "content" | "status">, embedding: number[]): KnowledgeEntry {
  const entry = base(partial);
  return { ...entry, embedding, embeddingModel: EMBEDDING_MODEL, contentHash: knowledgeContentHash(entry) };
}

const AS_OF = "2026-06-01T00:00:00.000Z";

describe("hybrid knowledge retrieval", () => {
  const privacy = embedded({ id: "k1", title: "سياسة الخصوصية", content: "لا نشارك أرقام العملاء في التعليقات العامة", status: "approved" }, [1, 0, 0]);
  const viewings = embedded({ id: "k2", title: "مواعيد المعاينات", content: "المعاينة تحتاج تأكيد موعد مسبق", status: "approved" }, [0, 1, 0]);

  it("retrieves a paraphrased question through semantics without keyword overlap", async () => {
    const result = await rankKnowledge({ knowledge: [privacy, viewings] }, "ممكن تنزروا رقمي هنا؟", AS_OF, { embed: async () => [[1, 0, 0]] });
    expect(result.map((item) => item.id)).toEqual(["k1"]);
  });

  it("falls back to keyword retrieval when the embedder fails or is unavailable", async () => {
    const failing = await rankKnowledge({ knowledge: [privacy, viewings] }, "سياسة الخصوصية", AS_OF, { embed: async () => { throw new Error("binding unavailable"); } });
    expect(failing.map((item) => item.id)).toEqual(["k1"]);
    const plain = await rankKnowledge({ knowledge: [privacy, viewings] }, "سياسة الخصوصية", AS_OF, {});
    expect(plain.map((item) => item.id)).toEqual(["k1"]);
  });

  it("excludes unapproved, expired, and archived entries", async () => {
    const entries = [
      embedded({ id: "a1", title: "عروض اكتوبر", content: "خصومات اكتوبر", status: "approved", expiresAt: "2026-01-01T00:00:00.000Z" }, [1, 0]),
      embedded({ id: "a2", title: "عروض نوفمبر", content: "خصومات نوفمبر", status: "proposed" }, [0, 1]),
      embedded({ id: "a3", title: "عروضDecember", content: "خصومات ديسمر", status: "approved" }, [1, 1]),
    ];
    const result = await rankKnowledge({ knowledge: entries }, "عروض", AS_OF, {});
    expect(result.map((item) => item.id)).toEqual(["a3"]);
  });

  it("only returns knowledge inside the active version snapshot", async () => {
    const version: AgentVersion = { id: "v1", organizationId: "org-akarino", version: "1.0", status: "active", knowledgeIds: ["k2"], playbook: "", createdAt: "2026-01-01T00:00:00.000Z" };
    const result = await rankKnowledge({ knowledge: [privacy, viewings] }, "أي استعلام", AS_OF, { version });
    expect(result.map((item) => item.id)).toEqual(["k2"]);
  });

  it("treats embeddings with a stale content hash as missing", async () => {
    const stale = { ...privacy, contentHash: "deadbeef" };
    const result = await rankKnowledge({ knowledge: [stale] }, "ممكن تنزروا رقمي هنا؟", AS_OF, { embed: async () => [[1, 0, 0]] });
    expect(result).toHaveLength(0);
  });
});
