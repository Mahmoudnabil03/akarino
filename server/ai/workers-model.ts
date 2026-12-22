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
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const result = await withTimeout(runtime.ai.run(runtime.model || DEFAULT_WORKERS_MODEL, {
        messages, temperature: 0.1, max_tokens: 1200,
        ...(attempt === 0 ? { response_format: { type: "json_schema", json_schema: schema } } : {}),
      }), options.timeoutMs ?? 12000);
      const response = (result as { response?: unknown })?.response;
      const value = typeof response === "string" ? JSON.parse(response.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "")) : response;
      const parsed = options.schema.safeParse(value);
      if (parsed.success) return parsed.data;
    } catch { /* Retry once using the schema in the prompt. */ }
  }
  return null;
}

/** Limit customer text before sending it to the model. */
export function modelText(text: string, limit = 1500): string {
  return text.replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g, "[email]")
    .replace(/(?:\+?\d[\d\s().-]{7,}\d)/g, "[phone]").slice(0, limit);
}
