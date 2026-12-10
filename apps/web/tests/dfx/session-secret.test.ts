import { afterEach, describe, expect, it, vi } from "vitest";

describe("session-token fail-fast", () => {
  const originalSecret = process.env.SESSION_SECRET;
  const originalClerkKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
  const originalClerkSecret = process.env.CLERK_SECRET_KEY;

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
    if (originalSecret !== undefined) process.env.SESSION_SECRET = originalSecret;
    else delete process.env.SESSION_SECRET;
    if (originalClerkKey !== undefined) process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY = originalClerkKey;
    else delete process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
    if (originalClerkSecret !== undefined) process.env.CLERK_SECRET_KEY = originalClerkSecret;
    else delete process.env.CLERK_SECRET_KEY;
  });

  it("throws in production non-Clerk mode when SESSION_SECRET is unset", async () => {
    vi.stubEnv("NODE_ENV", "production");
    delete process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
    delete process.env.CLERK_SECRET_KEY;
    delete process.env.SESSION_SECRET;
    vi.resetModules();
    const { createSessionValue } = await import("@/lib/marketplace/session-token");
    expect(() => createSessionValue("user-1")).toThrow("SESSION_SECRET must be set");
  });

  it("does not throw in dev when SESSION_SECRET is unset", async () => {
    vi.stubEnv("NODE_ENV", "development");
    delete process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
    delete process.env.CLERK_SECRET_KEY;
    delete process.env.SESSION_SECRET;
    vi.resetModules();
    const { createSessionValue } = await import("@/lib/marketplace/session-token");
    expect(() => createSessionValue("user-1")).not.toThrow();
  });

  it("does not throw in production when Clerk is configured", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "pk_test_dummy");
    vi.stubEnv("CLERK_SECRET_KEY", "sk_test_dummy");
    delete process.env.SESSION_SECRET;
    vi.resetModules();
    const { createSessionValue } = await import("@/lib/marketplace/session-token");
    expect(() => createSessionValue("user-1")).not.toThrow();
  });

  it("does not throw in production non-Clerk mode when SESSION_SECRET is set", async () => {
    vi.stubEnv("NODE_ENV", "production");
    delete process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
    delete process.env.CLERK_SECRET_KEY;
    vi.stubEnv("SESSION_SECRET", "a-very-secure-secret-key-for-testing");
    vi.resetModules();
    const { createSessionValue } = await import("@/lib/marketplace/session-token");
    expect(() => createSessionValue("user-1")).not.toThrow();
  });

  it("round-trips a valid session token", async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("SESSION_SECRET", "test-secret-key");
    vi.resetModules();
    const { createSessionValue, readSessionValue } = await import("@/lib/marketplace/session-token");
    const token = createSessionValue("user-123");
    expect(readSessionValue(token)).toBe("user-123");
  });

  it("rejects a tampered token", async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("SESSION_SECRET", "test-secret-key");
    vi.resetModules();
    const { createSessionValue, readSessionValue } = await import("@/lib/marketplace/session-token");
    const token = createSessionValue("user-123");
    const tampered = token.slice(0, -2) + "XX";
    expect(readSessionValue(tampered)).toBeNull();
  });

  it("exports SESSION_COOKIE constant", async () => {
    vi.resetModules();
    const { SESSION_COOKIE } = await import("@/lib/marketplace/session-token");
    expect(SESSION_COOKIE).toBe("hra_session");
  });
});