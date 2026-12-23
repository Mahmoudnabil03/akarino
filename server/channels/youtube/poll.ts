import "server-only";
import { now, readStore, transact } from "@/server/db/repository";
import { getValidGoogleAccessToken, isGoogleAuthFailure } from "@/server/calendar/google";
import { ingestNormalizedIncoming } from "@/server/conversations/ingest";
import type { NormalizedIncoming } from "../types";

const YOUTUBE_API = "https://youtube.googleapis.com/youtube/v3";
const MAX_COMMENT_PAGES = 3;
const MAX_RESULTS = 50;

type ChannelsResponse = { items?: Array<{ id: string }>; error?: { message?: string } };
type CommentThread = {
  snippet?: {
    topLevelComment?: {
      id?: string;
      snippet?: {
        authorDisplayName?: string;
        authorChannelId?: { value?: string } | string;
        textOriginal?: string;
        textDisplay?: string;
        publishedAt?: string;
      };
    };
  };
};
type CommentThreadsResponse = { items?: CommentThread[]; nextPageToken?: string; error?: { message?: string } };

async function markConnectionExpired(connectionId: string): Promise<void> {
  await transact((store) => {
    const connection = store.calendarConnections.find((item) => item.id === connectionId);
    if (connection) connection.status = "expired";
    const youtube = store.channels.find((item) => item.provider === "youtube");
    const anyConnected = store.calendarConnections.some((item) => item.provider === "google" && item.status === "connected");
    if (youtube && !anyConnected) {
      youtube.status = "attention";
      youtube.detail = "اربط Google لتفعيل قراءة تعليقات YouTube والرد عليها. الرسائل الخاصة غير مدعومة.";
    }
  });
}

async function updateConnectionSync(connectionId: string, channelId: string): Promise<void> {
  await transact((store) => {
    const connection = store.calendarConnections.find((item) => item.id === connectionId);
    if (connection) {
      connection.youtubeChannelId = channelId;
      connection.lastSyncAt = now();
    }
    const youtube = store.channels.find((item) => item.provider === "youtube");
    if (youtube) {
      youtube.status = "connected";
      youtube.lastSyncAt = now();
    }
  });
}

export async function pollYouTubeComments(): Promise<{ polled: number; ingested: number; errors: string[] }> {
  const store = await readStore();
  let ingested = 0;
  let polled = 0;
  const errors: string[] = [];
  const connections = store.calendarConnections.filter((item) => item.provider === "google" && item.status === "connected");

  for (const connection of connections) {
    try {
      const token = await getValidGoogleAccessToken(connection.userId);
      if (!token) {
        errors.push(`No Google access token for ${connection.accountEmail}`);
        continue;
      }
      const channelsResponse = await fetch(`${YOUTUBE_API}/channels?part=id&mine=true`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(12_000),
      });
      const channels = await channelsResponse.json().catch(() => ({})) as ChannelsResponse;
      if (!channelsResponse.ok) {
        const message = channels.error?.message || `YouTube channels request failed (${channelsResponse.status})`;
        if (channelsResponse.status === 401 || isGoogleAuthFailure(message)) await markConnectionExpired(connection.id);
        errors.push(message);
        continue;
      }
      const channelId = channels.items?.[0]?.id;
      if (!channelId) {
        errors.push(channels.error?.message || `No YouTube channel for ${connection.accountEmail}`);
        continue;
      }

      let pageToken: string | undefined;
      let pages = 0;
      let commentsFailed = false;
      const seenComments = new Set<string>();
      while (pages < MAX_COMMENT_PAGES) {
        pages += 1;
        const params = new URLSearchParams({
          part: "snippet",
          allThreadsRelatedToChannelId: channelId,
          maxResults: String(MAX_RESULTS),
          order: "time",
          textFormat: "plainText",
        });
        if (pageToken) params.set("pageToken", pageToken);
        const commentsResponse = await fetch(`${YOUTUBE_API}/commentThreads?${params.toString()}`, {
          headers: { Authorization: `Bearer ${token}` },
          signal: AbortSignal.timeout(12_000),
        });
        const payload = await commentsResponse.json().catch(() => ({})) as CommentThreadsResponse;
        if (!commentsResponse.ok) {
          const message = payload.error?.message || `YouTube comments request failed (${commentsResponse.status})`;
          if (commentsResponse.status === 401 || isGoogleAuthFailure(message)) await markConnectionExpired(connection.id);
          errors.push(message);
          commentsFailed = true;
          break;
        }

        for (const thread of payload.items || []) {
          const comment = thread.snippet?.topLevelComment;
          const snippet = comment?.snippet;
          if (!comment?.id || !snippet) continue;
          const text = snippet.textOriginal ?? snippet.textDisplay;
          if (!text) continue;
          const authorId = typeof snippet.authorChannelId === "string" ? snippet.authorChannelId : snippet.authorChannelId?.value || comment.id;
          // Skip the channel owner's own comments/replies so the workspace never ingests itself.
          if (authorId === channelId) continue;
          if (seenComments.has(comment.id)) continue;
          seenComments.add(comment.id);
          polled += 1;
          const event: NormalizedIncoming = {
            provider: "youtube",
            eventId: comment.id,
            externalAccountId: channelId,
            externalThreadId: comment.id,
            externalMessageId: comment.id,
            senderId: authorId,
            senderName: snippet.authorDisplayName || "معلق YouTube",
            type: "comment",
            text: text.slice(0, 4000),
            sentAt: snippet.publishedAt || new Date().toISOString(),
          };
          const result = await ingestNormalizedIncoming(event);
          if (!result.duplicate) ingested += 1;
        }

        pageToken = payload.nextPageToken;
        if (!pageToken) break;
      }

      if (!commentsFailed) await updateConnectionSync(connection.id, channelId);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown YouTube polling error";
      if (isGoogleAuthFailure(message)) await markConnectionExpired(connection.id);
      errors.push(message);
    }
  }
  return { polled, ingested, errors };
}
