import "server-only";
import { z } from "zod";

export const DEFAULT_WORKERS_MODEL = "@cf/google/gemma-4-26b-a4b-it";

type AiBinding = {
  run(model: string, input: Record<string, unknown>): Promise<unknown>;
};
type ModelRuntime = { ai: AiBinding; model?: string };

function getRuntime(): ModelRuntime | null {
  const context = (globalThis as unknown as Record<symbol, { env?: { AI?: AiBinding; AI_MODEL?: string } }>)[Symbol.for("__cloudflare-context__")];
  if (!context?.env?.AI) return null;
  return { ai: context.env.AI, model: context.env.AI_MODEL || process.env.AI_MODEL };
}

type ChatCompletionResult = {
  response?: unknown;
  choices?: Array<{ message?: { content?: unknown } }>;
};

function modelPayload(result: unknown): unknown {
  const value = result as ChatCompletionResult | null | undefined;
  if (!value) return undefined;
  // Older Workers AI text models return `{ response }`; chat-completion models such as Gemma 4
  // return an OpenAI-compatible payload under `choices[0].message.content`.
  if (value.response !== undefined && value.response !== null) return value.response;
  const content = value.choices?.[0]?.message?.content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content.map((part) => typeof part === "string" ? part : typeof (part as { text?: unknown })?.text === "string" ? (part as { text: string }).text : "").join("");
  }
  return undefined;
}

function parseModelJson(payload: unknown): unknown {
  if (typeof payload !== "string") return payload;
  const trimmed = payload.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
  if (!trimmed) return undefined;
  try { return JSON.parse(trimmed); } catch { /* Try extracting a JSON object from surrounding text. */ }
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start >= 0 && end > start) {
    try { return JSON.parse(trimmed.slice(start, end + 1)); } catch { /* Invalid structured output. */ }
  }
  return undefined;
}

async function withTimeout<T>(operation: Promise<T>, milliseconds: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      operation,
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("Model timeout")), milliseconds); }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Whether a Workers AI binding is available in this runtime. */
export function modelRuntimeAvailable(): boolean {
  return getRuntime() !== null;
}

/** The reply model that would be used in this runtime (for evaluation-run records). */
export function activeModelName(): string {
  return getRuntime()?.model || DEFAULT_WORKERS_MODEL;
}

/** Multilingual (Arabic + English) embedding model used for semantic knowledge retrieval. */
export const EMBEDDING_MODEL = "@cf/baai/bge-m3";

/**
 * Embed a batch of texts. Returns one vector per input, or null when the binding is
 * unavailable or the call fails — callers must fall back to keyword retrieval.
 */
export async function embedTexts(texts: string[], timeoutMs = 12000): Promise<number[][] | null> {
  const runtime = getRuntime();
  if (!runtime || !texts.length) return null;
  try {
    const result = await withTimeout(runtime.ai.run(EMBEDDING_MODEL, { text: texts }), timeoutMs);
    // bge-m3 returns `{ shape: [count, dimensions], data: number[][] }`; some runtimes unwrap to `data`.
    const value = result as { data?: unknown } | unknown;
    const vectors = Array.isArray(value) ? value : (value as { data?: unknown })?.data;
    if (!Array.isArray(vectors) || vectors.length !== texts.length) return null;
    const normalized = vectors.map((vector) => {
      if (!Array.isArray(vector) || !vector.length || vector.some((part) => typeof part !== "number" || !Number.isFinite(part))) return null;
      return vector as number[];
    });
    if (normalized.some((vector) => vector === null)) return null;
    return normalized as number[][];
  } catch (error) {
    console.warn("[workers-ai] embedding failed", { model: EMBEDDING_MODEL, error: error instanceof Error ? error.message : String(error) });
    return null;
  }
}

/** Request a bounded, validated result. Null means the caller must take no AI action. */
export async function runStructuredModel<T>(options: {
  schema: z.ZodType<T>;
  instruction: string;
  data: unknown;
  runtime?: ModelRuntime | null;
  timeoutMs?: number;
}): Promise<T | null> {
  const runtime = options.runtime === undefined ? getRuntime() : options.runtime;
  if (!runtime) return null;
  const schema = z.toJSONSchema(options.schema, { target: "draft-7" });
  const messages = [
    { role: "system", content: `${options.instruction}\nReturn a JSON object matching this schema: ${JSON.stringify(schema)}` },
    { role: "user", content: JSON.stringify(options.data) },
  ];
  const model = runtime.model || DEFAULT_WORKERS_MODEL;
  // Gemma 4 enables reasoning by default, which can consume the whole output budget and leave
  // the JSON content empty. Disable it for structured extraction while keeping the schema prompt.
  const thinkingOptions = /^@cf\/google\/gemma-4/.test(model) ? { chat_template_kwargs: { enable_thinking: false } } : {};
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const result = await withTimeout(runtime.ai.run(model, {
        messages, temperature: 0.1, max_tokens: 1200, ...thinkingOptions,
        ...(attempt === 0 ? { response_format: { type: "json_schema", json_schema: schema } } : {}),
      }), options.timeoutMs ?? 12000);
      const value = parseModelJson(modelPayload(result));
      const parsed = options.schema.safeParse(value);
      if (parsed.success) return parsed.data;
      console.warn("[workers-ai] output failed validation", { model, attempt: attempt + 1, issues: parsed.error.issues.slice(0, 5) });
    } catch (error) {
      console.warn("[workers-ai] call failed", { model, attempt: attempt + 1, error: error instanceof Error ? error.message : String(error) });
    }
  }
  return null;
}

/** Limit customer text before sending it to the model. */
export function modelText(text: string, limit = 1500): string {
  return text.replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g, "[email]")
    .replace(/(?:\+?\d[\d\s().-]{7,}\d)/g, "[phone]").slice(0, limit);
}
