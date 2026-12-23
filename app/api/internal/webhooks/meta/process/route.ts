import { NextRequest, NextResponse } from "next/server";
import { internalUnauthorized, isInternalAuthorized } from "@/server/auth/internal";
import { normalizeMetaPayload } from "@/server/channels/meta/normalize";
import { ingestNormalizedIncoming, markWebhookProcessed } from "@/server/conversations/ingest";
import { readStore } from "@/server/db/repository";
import { leadgenWebhookEventId, normalizeMetaLeadgen, processMetaLeadgenEvents } from "@/server/meta/leadgen";

export const dynamic = "force-dynamic";

type ProcessBody = { recordId?: string; eventIds?: string[] };

export async function POST(request: NextRequest) {
  if (!isInternalAuthorized(request)) return internalUnauthorized();
  let body: ProcessBody;
  try { body = await request.json() as ProcessBody; } catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }); }
  const store = await readStore();
  const wanted = new Set((body.eventIds || []).filter(Boolean));
  const record = body.recordId
    ? store.secrets.webhookEvents.find((item) => item.id === body.recordId)
    : store.secrets.webhookEvents.find((item) => !wanted.size || wanted.has(item.externalEventId));
  if (!record || !record.rawPayload || record.rawPayload === "[REDACTED_AFTER_FAILURE]") {
    return NextResponse.json({ error: "Webhook payload not available" }, { status: 404 });
  }
  let payload: unknown;
  try { payload = JSON.parse(record.rawPayload); } catch { return NextResponse.json({ error: "Invalid stored payload" }, { status: 422 }); }
  // Instant Form submissions carry no message payload; ingest them through the leadgen flow.
  const leadgenEvents = normalizeMetaLeadgen(payload).filter((event) => !wanted.size || wanted.has(leadgenWebhookEventId(event.leadgenId)));
  if (leadgenEvents.length) {
    let leadgenProcessed = 0;
    let leadgenDuplicates = 0;
    let leadgenError: Error | undefined;
    for (const event of leadgenEvents) {
      const eventId = leadgenWebhookEventId(event.leadgenId);
      const [result] = await processMetaLeadgenEvents([event]);
      if (result.state === "failed") { leadgenError ||= new Error(result.error || "leadgen_processing_failed"); break; }
      if (result.state === "duplicate") leadgenDuplicates += 1;
      else leadgenProcessed += 1;
      await markWebhookProcessed(eventId);
    }
    if (leadgenError) return NextResponse.json({ error: leadgenError.message, processed: leadgenProcessed, duplicates: leadgenDuplicates }, { status: 500 });
    return NextResponse.json({ processed: leadgenProcessed, duplicates: leadgenDuplicates, events: leadgenEvents.length });
  }
  const events = normalizeMetaPayload(payload).filter((event) => !wanted.size || wanted.has(event.eventId));
  let processed = 0;
  let duplicates = 0;
  let firstError: Error | undefined;
  for (const event of events) {
    try {
      const result = await ingestNormalizedIncoming(event);
      if (result.duplicate) duplicates += 1;
      else processed += 1;
      await markWebhookProcessed(event.eventId);
    } catch (error) {
      firstError ||= error instanceof Error ? error : new Error("Processing failed");
      break;
    }
  }
  if (firstError) {
    // Leave the stored record available for Queue retry; do not mark it failed or redact it here.
    return NextResponse.json({ error: firstError.message, processed, duplicates }, { status: 500 });
  }
  return NextResponse.json({ processed, duplicates, events: events.length });
}
