import { NextRequest, NextResponse } from "next/server";
import { env } from "@/lib/env";
import { verifyTikTokSignature } from "@/server/channels/tiktok";

export async function POST(request: NextRequest) {
  const raw = await request.text();
  if (!env.tiktokEnabled) return NextResponse.json({ error: "TikTok integration is not enabled for this deployment", supported: false }, { status: 503 });
  if (!verifyTikTokSignature(raw, request.headers.get("x-tiktok-signature") || request.headers.get("tiktok-signature"))) return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  return NextResponse.json({ received: true, supported: false, detail: "Payload verified. Enable the exact granted TikTok capability adapter before ingestion; no success is simulated." }, { status: 202 });
}
