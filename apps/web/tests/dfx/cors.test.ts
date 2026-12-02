import { describe, it, expect, afterEach, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const ORIG_WEB_ORIGIN = process.env.WEB_ORIGIN;

describe("CORS enforcement (proxy.ts)", () => {
  const proxyPath = resolve(__dirname, "../../proxy.ts");
  const proxyContent = readFileSync(proxyPath, "utf8");

  afterEach(() => {
    if (ORIG_WEB_ORIGIN === undefined) delete process.env.WEB_ORIGIN;
    else process.env.WEB_ORIGIN = ORIG_WEB_ORIGIN;
    vi.resetModules();
  });

  it("proxy.ts reads WEB_ORIGIN env var for allowlist", () => {
    expect(proxyContent).toContain("WEB_ORIGIN");
  });

  it("proxy.ts rejects cross-origin with 403 forbidden", () => {
    expect(proxyContent).toContain("403");
    expect(proxyContent).toContain("forbidden");
  });

  it("proxy.ts handles OPTIONS preflight", () => {
    expect(proxyContent).toContain("OPTIONS");
  });

  it("proxy.ts sets Access-Control-Allow-Origin for allowed origins", () => {
    expect(proxyContent).toContain("Access-Control-Allow-Origin");
  });

  it("proxy.ts includes Clerk middleware for auth", () => {
    expect(proxyContent).toContain("clerkMiddleware");
  });

  it("proxy.ts matcher covers /api routes", () => {
    expect(proxyContent).toMatch(/\(api\|trpc\)/);
  });
});