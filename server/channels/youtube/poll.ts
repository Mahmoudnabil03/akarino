import "server-only";
import { readStore } from "@/server/db/repository";
import { getValidGoogleAccessToken } from "@/server/calendar/google";
import { ingestNormalizedIncoming } from "@/server/conversations/ingest";
import type { NormalizedIncoming } from "../types";

export async function pollYouTubeComments(): Promise<{ polled: number; ingested: number; errors: string[] }> {
  const store = await readStore(); let ingested = 0; let polled = 0; const errors: string[] = [];
  for (const connection of store.calendarConnections.filter((item) => item.status === "connected")) {
    try {
      const token = await getValidGoogleAccessToken(connection.userId);
      if (!token) continue;
      const channelsResponse = await fetch("https://youtube.googleapis.com/youtube/v3/channels?part=id&mine=true", { headers: { Authorization: `Bearer ${token}` } });
      const channels = await channelsResponse.json() as { items?: Array<{ id: string }>; error?: { message?: string } };
      const channelId = channels.items?.[0]?.id;
      if (!channelId) { errors.push(channels.error?.message || `No YouTube channel for ${connection.accountEmail}`); continue; }
      const commentsResponse = await fetch(`https://youtube.googleapis.com/youtube/v3/commentThreads?part=snippet&allThreadsRelatedToChannelId=${channelId}&maxResults=50&order=time&textFormat=plainText`, { headers: { Authorization: `Bearer ${token}` } });
      const payload = await commentsResponse.json() as { items?: Array<{ id: string; snippet?: { topLevelComment?: { id?: string; snippet?: { authorDisplayName?: string; authorChannelId?: { value?: string } | string; textOriginal?: string; publishedAt?: string } } } }>; error?: { message?: string } };
      if (!commentsResponse.ok) { errors.push(payload.error?.message || "YouTube comments request failed"); continue; }
      for (const thread of payload.items || []) {
        const comment = thread.snippet?.topLevelComment; const snippet = comment?.snippet;
        if (!comment?.id || !snippet?.textOriginal) continue;
        polled += 1;
        const authorId = typeof snippet.authorChannelId === "string" ? snippet.authorChannelId : snippet.authorChannelId?.value || comment.id;
        const event: NormalizedIncoming = { provider: "youtube", eventId: comment.id, externalAccountId: channelId, externalThreadId: comment.id, externalMessageId: comment.id, senderId: authorId, senderName: snippet.authorDisplayName || "معلق YouTube", type: "comment", text: snippet.textOriginal.slice(0, 4000), sentAt: snippet.publishedAt || new Date().toISOString() };
        const result = await ingestNormalizedIncoming(event); if (!result.duplicate) ingested += 1;
      }
    } catch (error) { errors.push(error instanceof Error ? error.message : "Unknown YouTube polling error"); }
  }
  return { polled, ingested, errors };
}
