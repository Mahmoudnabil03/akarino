import { after, NextRequest, NextResponse } from "next/server";
import { env } from "@/lib/env";
import { clientIp, isFlooded } from "@/lib/rate-limit";
import { detectMetaPlatform, metaAppSecretFor, verifyMetaSignature } from "@/server/channels/meta";
import { normalizeMetaPayload } from "@/server/channels/meta/normalize";
import { ingestNormalizedIncoming, markWebhookProcessed } from "@/server/conversations/ingest";
import { id, now, transact } from "@/server/db/repository";
import { enqueueWebhookMessages } from "@/server/integrations/webhook-queue";
import { leadgenWebhookEventId, normalizeMetaLeadgen, processMetaLeadgenEvents } from "@/server/meta/leadgen";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const mode = params.get("hub.mode");
  const token = params.get("hub.verify_token");
  const challenge = params.get("hub.challenge");
  if (mode === "subscribe" && token && env.metaVerifyToken && token === env.metaVerifyToken) {
    console.log("Meta webhook verification succeeded (shared verify token)");
    return new Response(challenge || "", { status: 200, headers: { "Content-Type": "text/plain" } });
  }
  return new Response("Verification failed", { status: 403 });
}

// Generous per-IP flood guard: only abnormal volumes are rejected — Meta's batched
// deliveries stay far below this — and forged payloads fail the HMAC check anyway.
const WEBHOOK_FLOOD_LIMIT_PER_10S = 600;

export async function POST(request: NextRequest) {
  if (isFlooded(`meta-webhook:${clientIp(request.headers)}`, WEBHOOK_FLOOD_LIMIT_PER_10S)) {
    return NextResponse.json({ error: "Too many webhook deliveries from this source" }, { status: 429 });
  }
  const raw = await request.text();
  // Determine the platform from the payload (not the URL) so the correct app secret is used,
  // then verify the X-Hub-Signature-256 HMAC over the raw body before trusting any event.
  let payload: unknown = null;
  let parseError = false;
  try { payload = JSON.parse(raw); } catch { parseError = true; }
  const platform = detectMetaPlatform(payload);
  if (!verifyMetaSignature(raw, request.headers.get("x-hub-signature-256"), metaAppSecretFor(platform))) return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  if (parseError) return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  const events = normalizeMetaPayload(payload);
  // Instant Form submissions arrive as page "leadgen" changes; dedupe them by leadgen id so a
  // redelivered webhook never creates a duplicate lead.
  const leadgenEvents = normalizeMetaLeadgen(payload);
  const eventIds = events.length
    ? events.map((event) => event.eventId)
    : leadgenEvents.length
      ? leadgenEvents.map((event) => leadgenWebhookEventId(event.leadgenId))
      : [`meta-${Buffer.from(raw).toString("base64").slice(0, 80)}`];
  const accepted = await transact((store) => {
    const recordIds: string[] = [];
    const freshEventIds: string[] = [];
    eventIds.forEach((eventId) => {
      if (store.secrets.webhookEvents.some((record) => record.externalEventId === eventId && record.provider !== "simulator")) return;
      const recordId = id("webhook");
      store.secrets.webhookEvents.unshift({ id: recordId, provider: events[0]?.provider || "messenger", externalEventId: eventId, rawPayload: raw.slice(0, 500_000), status: "received", receivedAt: now() });
      recordIds.push(recordId);
      freshEventIds.push(eventId);
    });
    store.secrets.webhookEvents = store.secrets.webhookEvents.slice(0, 2000);
    return { recordIds, freshEventIds };
  });
  if (!accepted.recordIds.length) return NextResponse.json({ received: true, duplicate: true });
  const queued = await enqueueWebhookMessages(accepted.recordIds.map((recordId, index) => ({
    recordId,
    eventIds: [accepted.freshEventIds[index]],
    provider: events[0]?.provider || "messenger",
    receivedAt: now(),
  })));
  if (!queued) {
    after(async () => {
      for (const event of events) {
        try { await ingestNormalizedIncoming(event); await markWebhookProcessed(event.eventId); }
        catch (error) { await markWebhookProcessed(event.eventId, error instanceof Error ? error.message : "Processing failed"); }
      }
      for (const event of leadgenEvents) {
        const eventId = leadgenWebhookEventId(event.leadgenId);
        try { await processMetaLeadgenEvents([event]); await markWebhookProcessed(eventId); }
        catch (error) { await markWebhookProcessed(eventId, error instanceof Error ? error.message : "Processing failed"); }
      }
    });
  }
  return NextResponse.json({ received: true, queued });
}
