import { describe, it, expect, beforeEach, vi } from "vitest";

const { mockGetPool, mockClassifyDbError } = vi.hoisted(() => ({
  mockGetPool: vi.fn(),
  mockClassifyDbError: vi.fn(() => "sql_error"),
}));

vi.mock("@/lib/server/db", () => ({
  getPool: mockGetPool,
  classifyDbError: mockClassifyDbError,
}));

describe("rate limiter (in-memory fallback)", () => {
  beforeEach(() => {
    mockGetPool.mockRejectedValue(new Error("database not available in test"));
    mockClassifyDbError.mockReturnValue("database_unavailable");
  });

  it("allows up to AUTH_RATE_LIMIT (30) requests per minute", async () => {
    const { rateLimit, AUTH_RATE_LIMIT } = await import("@/lib/server/rate-limit");
    expect(AUTH_RATE_LIMIT).toBe(30);
    for (let i = 0; i < AUTH_RATE_LIMIT; i++) {
      const result = await rateLimit(`auth-test-allow`, AUTH_RATE_LIMIT);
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

  it("different keys are tracked independently", async () => {
    const { rateLimit, AUTH_RATE_LIMIT } = await import("@/lib/server/rate-limit");
    for (let i = 0; i < 5; i++) {
      const r1 = await rateLimit("key-a", AUTH_RATE_LIMIT);
      const r2 = await rateLimit("key-b", AUTH_RATE_LIMIT);
      expect(r1.allowed).toBe(true);
      expect(r2.allowed).toBe(true);
    }
  });
});