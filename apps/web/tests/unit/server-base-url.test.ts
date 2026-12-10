import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("serverBaseUrl", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("uses VERCEL_URL when set", async () => {
    vi.stubEnv("VERCEL_URL", "abc123.vercel.app");
    vi.stubEnv("NODE_ENV", "production");
    const { serverBaseUrl } = await import("@/lib/api");
    expect(serverBaseUrl()).toBe("https://abc123.vercel.app");
  });

  it("uses NEXT_PUBLIC_VERCEL_URL when VERCEL_URL is not set", async () => {
    vi.stubEnv("VERCEL_URL", "");
    vi.stubEnv("NEXT_PUBLIC_VERCEL_URL", "https://xyz789.vercel.app");
    vi.stubEnv("NODE_ENV", "production");
    const { serverBaseUrl } = await import("@/lib/api");
    expect(serverBaseUrl()).toBe("https://xyz789.vercel.app");
  });

  it("uses APP_URL when Vercel URLs are not set", async () => {
    vi.stubEnv("VERCEL_URL", "");
    vi.stubEnv("NEXT_PUBLIC_VERCEL_URL", "");
    vi.stubEnv("APP_URL", "https://hrassistant.example.com/");
    vi.stubEnv("NODE_ENV", "production");
    const { serverBaseUrl } = await import("@/lib/api");
    expect(serverBaseUrl()).toBe("https://hrassistant.example.com");
  });

  it("throws in production when no URL is set", async () => {
    vi.stubEnv("VERCEL_URL", "");
    vi.stubEnv("NEXT_PUBLIC_VERCEL_URL", "");
    vi.stubEnv("APP_URL", "");
    vi.stubEnv("NODE_ENV", "production");
    const { serverBaseUrl } = await import("@/lib/api");
    expect(() => serverBaseUrl()).toThrow(/configuration/i);
  });

  it("falls back to localhost in development", async () => {
    vi.stubEnv("VERCEL_URL", "");
    vi.stubEnv("NEXT_PUBLIC_VERCEL_URL", "");
    vi.stubEnv("APP_URL", "");
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("PORT", "3001");
    const { serverBaseUrl } = await import("@/lib/api");
    expect(serverBaseUrl()).toBe("http://localhost:3001");
  });

  it("uses default port 3000 when PORT is not set", async () => {
    vi.stubEnv("VERCEL_URL", "");
    vi.stubEnv("NEXT_PUBLIC_VERCEL_URL", "");
    vi.stubEnv("APP_URL", "");
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("PORT", "");
    const { serverBaseUrl } = await import("@/lib/api");
    expect(serverBaseUrl()).toBe("http://localhost:3000");
  });
});

describe("serverApiUrl", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("combines base URL with API path", async () => {
    vi.stubEnv("APP_URL", "https://example.com");
    vi.stubEnv("NODE_ENV", "production");
    const { serverApiUrl } = await import("@/lib/api");
    expect(serverApiUrl("/v1/counties")).toBe("https://example.com/api/v1/counties");
  });

  it("uses VERCEL_URL as base", async () => {
    vi.stubEnv("VERCEL_URL", "prod.vercel.app");
    vi.stubEnv("NODE_ENV", "production");
    const { serverApiUrl } = await import("@/lib/api");
    expect(serverApiUrl("/v1/me")).toBe("https://prod.vercel.app/api/v1/me");
  });
});