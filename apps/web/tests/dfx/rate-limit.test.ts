import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

const ORIG_UPSTASH_URL = process.env.UPSTASH_REDIS_REST_URL;
const ORIG_UPSTASH_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN;

describe("rate limiter (dev fallback)", () => {
  beforeEach(() => {
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    vi.resetModules();
  });

  afterEach(() => {
    if (ORIG_UPSTASH_URL === undefined) delete process.env.UPSTASH_REDIS_REST_URL;
    else process.env.UPSTASH_REDIS_REST_URL = ORIG_UPSTASH_URL;
    if (ORIG_UPSTASH_TOKEN === undefined) delete process.env.UPSTASH_REDIS_REST_TOKEN;
    else process.env.UPSTASH_REDIS_REST_TOKEN = ORIG_UPSTASH_TOKEN;
    vi.resetModules();
  });

  it("allows up to AUTH_RATE_LIMIT (30) requests per minute", async () => {
    const { rateLimit, AUTH_RATE_LIMIT } = await import("@/lib/server/rate-limit");
    expect(AUTH_RATE_LIMIT).toBe(30);
    for (let i = 0; i < AUTH_RATE_LIMIT; i++) {
      const result = await rateLimit(`auth-test-${i % 1}`, AUTH_RATE_LIMIT);
      expect(result.allowed).toBe(true);
    }
  });

  it("denies the 31st request with retryAfter > 0", async () => {
    const { rateLimit, AUTH_RATE_LIMIT } = await import("@/lib/server/rate-limit");
    const key = "auth-deny-test";
    for (let i = 0; i < AUTH_RATE_LIMIT; i++) {
      await rateLimit(key, AUTH_RATE_LIMIT);
    }
    const result = await rateLimit(key, AUTH_RATE_LIMIT);
    expect(result.allowed).toBe(false);
    expect(result.retryAfter).toBeGreaterThan(0);
  });

  it("WEBHOOK_RATE_LIMIT is 60", async () => {
    const { WEBHOOK_RATE_LIMIT } = await import("@/lib/server/rate-limit");
    expect(WEBHOOK_RATE_LIMIT).toBe(60);
  });
});