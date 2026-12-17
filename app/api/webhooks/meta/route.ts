import { after, NextRequest, NextResponse } from "next/server";
import { env } from "@/lib/env";
import { verifyMetaSignature } from "@/server/channels/meta";
import { normalizeMetaPayload } from "@/server/channels/meta/normalize";
import { ingestNormalizedIncoming, markWebhookProcessed } from "@/server/conversations/ingest";
import { id, now, transact } from "@/server/db/repository";
import { enqueueWebhookMessages } from "@/server/integrations/webhook-queue";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  if (params.get("hub.mode") === "subscribe" && params.get("hub.verify_token") === env.metaVerifyToken && env.metaVerifyToken) return new Response(params.get("hub.challenge") || "", { status: 200, headers: { "Content-Type": "text/plain" } });
  return new Response("Verification failed", { status: 403 });
}

export async function POST(request: NextRequest) {
  const raw = await request.text();
  if (!verifyMetaSignature(raw, request.headers.get("x-hub-signature-256"))) return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  let payload: unknown;
  try { payload = JSON.parse(raw); } catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }); }
  const events = normalizeMetaPayload(payload);
  const eventIds = events.length ? events.map((event) => event.eventId) : [`meta-${Buffer.from(raw).toString("base64").slice(0, 80)}`];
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
  const queued = await enqueueWebhookMessages([{ recordId: accepted.recordIds[0], eventIds: accepted.freshEventIds, provider: events[0]?.provider || "messenger", receivedAt: now() }]);
  if (!queued) {
    after(async () => {
      for (const event of events) {
        try { await ingestNormalizedIncoming(event); await markWebhookProcessed(event.eventId); }
        catch (error) { await markWebhookProcessed(event.eventId, error instanceof Error ? error.message : "Processing failed"); }
      }
    });
  }
  return NextResponse.json({ received: true, queued });
}
