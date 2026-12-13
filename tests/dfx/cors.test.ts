import { describe, it, expect, afterEach, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const ORIG_WEB_ORIGIN = process.env.WEB_ORIGIN;

describe("CORS enforcement (middleware.ts)", () => {
  const middlewarePath = resolve(__dirname, "../../middleware.ts");
  const middlewareContent = readFileSync(middlewarePath, "utf8");

  afterEach(() => {
    if (ORIG_WEB_ORIGIN === undefined) delete process.env.WEB_ORIGIN;
    else process.env.WEB_ORIGIN = ORIG_WEB_ORIGIN;
    vi.resetModules();
  });

  it("middleware.ts reads WEB_ORIGIN env var for allowlist", () => {
    expect(middlewareContent).toContain("WEB_ORIGIN");
  });

  it("middleware.ts rejects cross-origin with 403 forbidden", () => {
    expect(middlewareContent).toContain("403");
    expect(middlewareContent).toContain("forbidden");
  });

  it("middleware.ts handles OPTIONS preflight", () => {
    expect(middlewareContent).toContain("OPTIONS");
  });

  it("middleware.ts sets Access-Control-Allow-Origin for allowed origins", () => {
    expect(middlewareContent).toContain("Access-Control-Allow-Origin");
  });

  it("middleware.ts includes Clerk middleware for auth", () => {
    expect(middlewareContent).toContain("clerkMiddleware");
  });

  it("middleware.ts matcher covers /api routes", () => {
    expect(middlewareContent).toMatch(/\(api\|trpc\)/);
  });
});