import { describe, expect, it } from "vitest";
import { clientIp, isFlooded } from "@/lib/rate-limit";

describe("webhook flood guard", () => {
  it("allows requests below the limit and blocks beyond it within one window", () => {
    const key = `unit-limit-${Math.random()}`;
    const base = 1_000_000;
    for (let index = 0; index < 5; index += 1) expect(isFlooded(key, 5, base + index)).toBe(false);
    expect(isFlooded(key, 5, base + 6)).toBe(true);
  });

  it("opens a fresh window after the period passes", () => {
    const key = `unit-window-${Math.random()}`;
    const base = 2_000_000;
    for (let index = 0; index < 6; index += 1) isFlooded(key, 5, base + index);
    expect(isFlooded(key, 5, base + 10_000)).toBe(false);
  });

  it("tracks different keys independently", () => {
    const base = 3_000_000;
    isFlooded("unit-key-a", 1, base);
    expect(isFlooded("unit-key-a", 1, base + 1)).toBe(true);
    expect(isFlooded("unit-key-b", 1, base + 1)).toBe(false);
  });

  it("reads the client IP from Cloudflare and proxy headers", () => {
    expect(clientIp(new Headers({ "cf-connecting-ip": "1.2.3.4" }))).toBe("1.2.3.4");
    expect(clientIp(new Headers({ "x-forwarded-for": "5.6.7.8, 9.9.9.9" }))).toBe("5.6.7.8");
    expect(clientIp(new Headers())).toBe("unknown");
  });
});