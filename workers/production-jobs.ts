interface Env {
  APP_URL: string;
  INTERNAL_JOBS_SECRET: string;
  AKARINO: Fetcher;
  WEBHOOK_QUEUE: Queue<{ recordId: string; eventIds: string[]; provider: string; receivedAt: string }>;
}

async function callInternal(path: string, env: Env, body?: unknown): Promise<void> {
  const url = `${env.APP_URL.replace(/\/$/, "")}${path}`;
  const init: RequestInit = {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.INTERNAL_JOBS_SECRET}`,
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  };
  // Service bindings call the `akarino` Worker directly. Fetching its *.workers.dev hostname from
  // inside another Worker on the same account returns 404 at the edge, so the binding is the
  // reliable path for queue processing and scheduled jobs.
  const response = env.AKARINO
    ? await env.AKARINO.fetch(new Request(url, init))
    : await fetch(url, { ...init, signal: AbortSignal.timeout(60_000) });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`${path} failed with HTTP ${response.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`);
  }
}

const DEAD_LETTER_QUEUE = "akarino-webhooks-dlq";

const handler = {
  async queue(batch: MessageBatch<{ recordId: string; eventIds: string[]; provider: string; receivedAt: string }>, env: Env): Promise<void> {
    // Messages here exhausted every retry on the main queue: alert the admins instead of
    // reprocessing, then acknowledge so dead letters are not delivered forever.
    if (batch.queue === DEAD_LETTER_QUEUE) {
      const messages = batch.messages.map((message) => ({ ...message.body, attempts: message.attempts }));
      try {
        await callInternal("/api/internal/jobs/dlq-alert", env, { queue: DEAD_LETTER_QUEUE, count: messages.length, messages });
        batch.ackAll();
      } catch (error) {
        console.error("Dead-letter alert failed; the queue will retry", error);
        batch.retryAll({ delaySeconds: 300 });
      }
      return;
    }
    for (const message of batch.messages) {
      try {
        await callInternal("/api/internal/webhooks/meta/process", env, message.body);
        message.ack();
      } catch (error) {
        console.error("Webhook processing failed; queue will retry", error);
        message.retry({ delaySeconds: 60 });
      }
    }
  },
  async scheduled(controller: ScheduledController, env: Env): Promise<void> {
    if (controller.cron === "*/10 * * * *") {
      const results = await Promise.allSettled([callInternal("/api/jobs/youtube", env), callInternal("/api/internal/jobs/office-reminders", env), callInternal("/api/internal/jobs/meta-capi", env)]);
      for (const result of results) if (result.status === "rejected") console.error("Scheduled job failed", result.reason);
    }
    if (controller.cron === "*/30 * * * *") await callInternal("/api/internal/jobs/unanswered", env);
    if (controller.cron === "0 3 * * *") {
      const results = await Promise.allSettled([callInternal("/api/internal/jobs/retention", env), callInternal("/api/internal/jobs/knowledge-embeddings", env)]);
      for (const result of results) if (result.status === "rejected") console.error("Scheduled job failed", result.reason);
    }
    if (controller.cron === "0 * * * *") await callInternal("/api/internal/jobs/development-news", env);
  },
};

export default handler;
