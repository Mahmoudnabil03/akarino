import { NextRequest, NextResponse } from "next/server";
import { internalUnauthorized, isInternalAuthorized } from "@/server/auth/internal";
import { pollYouTubeComments } from "@/server/channels/youtube/poll";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  if (!isInternalAuthorized(request)) return internalUnauthorized();
  return NextResponse.json(await pollYouTubeComments());
}
