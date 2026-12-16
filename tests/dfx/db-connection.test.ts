import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { mockQuery, mockRelease } = vi.hoisted(() => ({
  mockQuery: vi.fn(),
  mockRelease: vi.fn(),
}));

vi.mock("pg", () => {
  class MockPool {
    query = mockQuery;
    async connect() {
      return { query: mockQuery, release: mockRelease };
    }
    async end() {}
  }
  return { default: { Pool: MockPool } };
});

import { __resetPool, getPool, classifyDbError, operatorHintFor, type FailureCategory } from "@/lib/server/db";
import { toProblem } from "@/lib/server/errors";

const VALID_URL = "postgres://postgres.abcdefghijklmno:password@aws-0-us-east-1.pooler.supabase.com:6543/postgres?sslmode=require";

let originalDbUrl: string | undefined;
let originalProbeTimeout: string | undefined;
let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  originalDbUrl = process.env.SUPABASE_DATABASE_URL;
  originalProbeTimeout = process.env.DB_PROBE_TIMEOUT_MS;
  consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  mockQuery.mockReset();
  mockRelease.mockReset();
  __resetPool();
});

afterEach(() => {
  if (originalDbUrl === undefined) delete process.env.SUPABASE_DATABASE_URL;
  else process.env.SUPABASE_DATABASE_URL = originalDbUrl;
  if (originalProbeTimeout === undefined) delete process.env.DB_PROBE_TIMEOUT_MS;
  else process.env.DB_PROBE_TIMEOUT_MS = originalProbeTimeout;
  consoleErrorSpy.mockRestore();
  __resetPool();
});

describe("getPool failure categorization", () => {
  it("throws env_missing when SUPABASE_DATABASE_URL is absent", async () => {
    delete process.env.SUPABASE_DATABASE_URL;
    await expect(getPool()).rejects.toMatchObject({ failureCategory: "env_missing" });
  });

  it("throws env_missing when SUPABASE_DATABASE_URL is whitespace-only", async () => {
    process.env.SUPABASE_DATABASE_URL = "   ";
    await expect(getPool()).rejects.toMatchObject({ failureCategory: "env_missing" });
  });

  it("throws env_malformed for an invalid URL", async () => {
    process.env.SUPABASE_DATABASE_URL = "not-a-url";
    await expect(getPool()).rejects.toMatchObject({ failureCategory: "env_malformed" });

  });

  it("throws network_unreachable on pg ECONNREFUSED", async () => {
    process.env.SUPABASE_DATABASE_URL = VALID_URL;
    mockQuery.mockRejectedValue(Object.assign(new Error("connect ECONNREFUSED"), { code: "ECONNREFUSED" }));
    await expect(getPool()).rejects.toMatchObject({ failureCategory: "network_unreachable" });
  });

  it("throws network_unreachable on TypeError: fetch failed (backward compat)", async () => {
    process.env.SUPABASE_DATABASE_URL = VALID_URL;
    mockQuery.mockRejectedValue(new TypeError("fetch failed"));
    await expect(getPool()).rejects.toMatchObject({ failureCategory: "network_unreachable" });
  });

  it("throws timeout on pg 57014 cancel", async () => {
    process.env.SUPABASE_DATABASE_URL = VALID_URL;
    mockQuery.mockRejectedValue(Object.assign(new Error("canceling statement due to statement timeout"), { code: "57014" }));
    await expect(getPool()).rejects.toMatchObject({ failureCategory: "timeout" });
  });

  it("throws timeout when probe exceeds DB_PROBE_TIMEOUT_MS", async () => {
    process.env.SUPABASE_DATABASE_URL = VALID_URL;
    process.env.DB_PROBE_TIMEOUT_MS = "500";
    mockQuery.mockReturnValue(new Promise(() => {}));
    await expect(getPool()).rejects.toMatchObject({ failureCategory: "timeout" });
  });

  it("throws sql_error on a non-transport query error", async () => {
    process.env.SUPABASE_DATABASE_URL = VALID_URL;
    mockQuery.mockRejectedValue(new Error("relation does not exist"));
    await expect(getPool()).rejects.toMatchObject({ failureCategory: "sql_error" });
  });

  it("caches the pool after a successful probe (no re-probe on second call)", async () => {
    process.env.SUPABASE_DATABASE_URL = VALID_URL;
    mockQuery.mockResolvedValue([{ "?column?": 1 }]);
    const first = await getPool();
    const second = await getPool();
    expect(second).toBe(first);
    expect(mockQuery).toHaveBeenCalledTimes(1);
  });

  it("re-probes after a failed probe (pool not cached)", async () => {
    process.env.SUPABASE_DATABASE_URL = VALID_URL;
    mockQuery.mockRejectedValueOnce(new TypeError("fetch failed"));
    await expect(getPool()).rejects.toMatchObject({ failureCategory: "network_unreachable" });
    mockQuery.mockResolvedValueOnce([{ "?column?": 1 }]);
    const recovered = await getPool();
    expect(recovered).toBeDefined();
    expect(mockQuery).toHaveBeenCalledTimes(2);
  });
});

describe("classifyDbError + operatorHintFor", () => {
  it("classifies TypeError as network_unreachable", () => {
    expect(classifyDbError(new TypeError("fetch failed"))).toBe("network_unreachable");
  });

  it("classifies Error with 'fetch failed' message as network_unreachable", () => {
    expect(classifyDbError(new Error("getaddrinfo failed: fetch failed"))).toBe("network_unreachable");
  });

  it("classifies pg ECONNREFUSED as network_unreachable", () => {
    expect(classifyDbError(Object.assign(new Error("connect ECONNREFUSED"), { code: "ECONNREFUSED" }))).toBe("network_unreachable");
  });

  it("classifies pg ENOENT (DNS) as network_unreachable", () => {
    expect(classifyDbError(Object.assign(new Error("getaddrinfo ENOENT db.example.supabase.co"), { code: "ENOENT" }))).toBe("network_unreachable");
  });

  it("classifies pg 57014 as timeout", () => {
    expect(classifyDbError(Object.assign(new Error("canceling statement due to statement timeout"), { code: "57014" }))).toBe("timeout");
  });

  it("echoes failureCategory when present on the error object", () => {
    const err = Object.assign(new Error("wrapped"), { failureCategory: "timeout" as FailureCategory });
    expect(classifyDbError(err)).toBe("timeout");
  });

  it("defaults to sql_error for unknown error shapes", () => {
    expect(classifyDbError(new Error("syntax error"))).toBe("sql_error");
    expect(classifyDbError("string")).toBe("sql_error");
    expect(classifyDbError(null)).toBe("sql_error");
  });

  it("classifies SELF_SIGNED_CERT_IN_CHAIN as tls_error", () => {
    expect(classifyDbError(Object.assign(new Error("self signed"), { code: "SELF_SIGNED_CERT_IN_CHAIN" }))).toBe("tls_error");
  });

  it("classifies CERT_HAS_EXPIRED as tls_error", () => {
    expect(classifyDbError(Object.assign(new Error("expired"), { code: "CERT_HAS_EXPIRED" }))).toBe("tls_error");
  });

  it("operatorHintFor returns non-empty string for every category", () => {
    const categories: FailureCategory[] = [
      "env_missing",
      "env_malformed",
      "network_unreachable",
      "sql_error",
      "timeout",
      "tls_error",
    ];
    for (const category of categories) {
      const hint = operatorHintFor(category);
      expect(hint.length).toBeGreaterThan(0);
      expect(hint.length).toBeLessThanOrEqual(200);
    }
  });
});

describe("client response unchanged (no failureCategory leaked)", () => {
  it("toProblem of a categorized db error omits failureCategory from the body", async () => {
    delete process.env.SUPABASE_DATABASE_URL;
    let caught: unknown;
    try {
      await getPool();
    } catch (err) {
      caught = err;
    }
    const response = toProblem(caught);
    const body = await response.json();
    expect(body).toMatchObject({
      type: "about:blank",
      title: "Database unavailable",
      status: 503,
      code: "database_unavailable",
    });
    expect(body).not.toHaveProperty("failureCategory");
    expect(body).not.toHaveProperty("operatorHint");
  });
});

describe("no secret leakage", () => {
  it("SUPABASE_DATABASE_URL value never appears in logs or error messages", async () => {
    const sentinel = "LEAK_SENTINEL_42";
    process.env.SUPABASE_DATABASE_URL = `postgres://postgres.abcdefghijklmno:${sentinel}@aws-0-us-east-1.pooler.supabase.com:6543/postgres?sslmode=require`;
    mockQuery.mockRejectedValue(new TypeError("fetch failed"));
    await expect(getPool()).rejects.toMatchObject({ failureCategory: "network_unreachable" });
    for (const call of consoleErrorSpy.mock.calls) {
      const serialized = JSON.stringify(call);
      expect(serialized).not.toContain(sentinel);
    }
  });
});