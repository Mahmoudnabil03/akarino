// Lightweight fixed-window flood guard for public webhook routes.
//
// Counters live in the current Worker isolate only, so this raises the bar against a
// single-source flood but is not a distributed limiter — for edge-level protection use
// Cloudflare WAF rate-limiting rules (see docs/CLOUDFLARE.md). Limits are deliberately
// generous: legitimate provider bursts (Meta delivers webhooks in batches from shared
// IPs) must never be throttled, and the guard fails open when keys saturate.
const WINDOW_MS = 10_000;
const MAX_TRACKED_KEYS = 5_000;

const windows = new Map<string, { count: number; startedAt: number }>();

export function clientIp(headers: Headers): string {
  return (
    headers.get("cf-connecting-ip") ||
    headers.get("x-real-ip") ||
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}

// Returns true when the key exceeded `limit` requests inside the current window.
export function isFlooded(key: string, limit: number, nowMs: number = Date.now()): boolean {
  const existing = windows.get(key);
  if (!existing || nowMs - existing.startedAt >= WINDOW_MS) {
    if (windows.size >= MAX_TRACKED_KEYS) {
      for (const [tracked, window] of windows) {
        if (nowMs - window.startedAt >= WINDOW_MS) windows.delete(tracked);
      }
      // Still saturated (e.g. a distributed flood of unique keys): fail open and reset.
      if (windows.size >= MAX_TRACKED_KEYS) windows.clear();
    }
    windows.set(key, { count: 1, startedAt: nowMs });
    return false;
  }
  existing.count += 1;
  return existing.count > limit;
}