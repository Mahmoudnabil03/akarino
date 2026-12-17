import "server-only";

const cloudflareContextSymbol = Symbol.for("__cloudflare-context__");

export type WebhookQueueMessage = {
  recordId: string;
  eventIds: string[];
  provider: string;
  receivedAt: string;
};

export async function getWebhookQueue(): Promise<Queue<WebhookQueueMessage> | null> {
  const context = (globalThis as unknown as Record<symbol, { env?: CloudflareEnv & { WEBHOOK_QUEUE?: Queue<WebhookQueueMessage> } | undefined }>)[cloudflareContextSymbol];
  return context?.env?.WEBHOOK_QUEUE ?? null;
}

export async function enqueueWebhookMessages(messages: WebhookQueueMessage[]): Promise<boolean> {
  const queue = await getWebhookQueue();
  if (!queue || !messages.length) return false;
  try {
    await queue.sendBatch(messages.map((message) => ({ body: message })));
    return true;
  } catch {
    return false;
  }
}
