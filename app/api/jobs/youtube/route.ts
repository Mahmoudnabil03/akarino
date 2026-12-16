import { NextRequest, NextResponse } from "next/server";
import { env } from "@/lib/env";
import { pollYouTubeComments } from "@/server/channels/youtube/poll";

export async function POST(request: NextRequest) {
  if (!env.cronSecret || request.headers.get("authorization") !== `Bearer ${env.cronSecret}`) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json(await pollYouTubeComments());
}
