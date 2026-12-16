import type { ConversationType, Provider } from "@/server/db/types";

export interface NormalizedIncoming {
  provider: Provider;
  eventId: string;
  externalAccountId: string;
  externalThreadId: string;
  externalMessageId: string;
  senderId: string;
  senderName: string;
  type: ConversationType;
  text: string;
  sentAt: string;
}

export interface OutboundRequest {
  provider: Provider;
  threadId: string;
  text: string;
  type: ConversationType;
  idempotencyKey: string;
  accessToken?: string;
}

export type OutboundResult =
  | { state: "sent"; externalId: string; providerResponse: string }
  | { state: "uncertain"; providerResponse: string }
  | { state: "failed"; error: string; retryable: boolean };

export interface ChannelAdapter {
  provider: Provider;
  send(request: OutboundRequest): Promise<OutboundResult>;
}
