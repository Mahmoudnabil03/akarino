import { NextRequest, NextResponse } from "next/server";
import { internalUnauthorized, isInternalAuthorized } from "@/server/auth/internal";
import { collectDevelopmentNews } from "@/server/news/collector";

export const dynamic = "force-dynamic";
export async function POST(request: NextRequest) {
  if (!isInternalAuthorized(request)) return internalUnauthorized();
  const feed = await collectDevelopmentNews();
  return NextResponse.json({ count: feed.articles.length, failedPublishers: feed.failedPublishers });
}
