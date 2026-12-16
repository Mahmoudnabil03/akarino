import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";
import type { ChannelAdapter } from "../types";

export function verifyTikTokSignature(rawBody: string, signature: string | null): boolean {
  if (!env.tiktokEnabled || !env.tiktokWebhookSecret || !signature) return false;
  const expected = createHmac("sha256", env.tiktokWebhookSecret).update(rawBody).digest("hex");
  const left = Buffer.from(signature.replace(/^sha256=/, ""));
  const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

export const tiktokAdapter: ChannelAdapter = {
  provider: "tiktok",
  async send() { return { state: "failed", error: "إرسال TikTok غير متاح حتى منح صلاحيات API رسمية والتحقق من قدرات الحساب.", retryable: false }; },
};
