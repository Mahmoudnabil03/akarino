import { NextRequest, NextResponse } from "next/server";
import { internalUnauthorized, isInternalAuthorized } from "@/server/auth/internal";
import { backfillKnowledgeEmbeddings } from "@/server/ai/embeddings";

export const dynamic = "force-dynamic";

// Scheduled embedding backfill: computes semantic vectors for approved knowledge that is
// missing a fresh one. Idempotent and bounded per run; invoked by the production-jobs worker.
export async function POST(request: NextRequest) {
  if (!isInternalAuthorized(request)) return internalUnauthorized();
  return NextResponse.json({ embedded: await backfillKnowledgeEmbeddings() });
}
