import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { promises as fsPromises } from "node:fs";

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

import {
  __resetPool,
  getPool,
  classifyDbError,
  operatorHintFor,
  categorizedDbError,
  loadRootCert,
  resolveSslConfig,
  detectSslConflict,
  type FailureCategory,
} from "@/lib/server/db";
import { toProblem } from "@/lib/server/errors";

const VALID_PEM = `-----BEGIN CERTIFICATE-----
MIIBhTCCASugAwIBAgIRAO8U5x8xSb6mZ9xN5xN5xN5wCgYIKoZIzj0EAwIw
MB8GA1UdIwQYMBaAFJxN5xN5xN5xN5xN5xN5xN5xN5xN5xN5xN5xN5xN5xN5
MAoGCCqGSM49BAMCMBAwDgYDVR0PAQH/BAQDAgeAMA0GCSqGSIb3DQEBCwUA
-----END CERTIFICATE-----`;

const VALID_URL = "postgres://postgres.abcdefghijklmno:password@aws-1-eu-west-1.pooler.supabase.com:5432/postgres?sslmode=require";

let originalDbUrl: string | undefined;
let originalRootCert: string | undefined;
let consoleErrorSpy: ReturnType<typeof vi.spyOn>;
let readFileSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  originalDbUrl = process.env.SUPABASE_DATABASE_URL;
  originalRootCert = process.env.DB_SSL_ROOT_CERT;
  consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  mockQuery.mockReset();
  mockRelease.mockReset();
  __resetPool();
});

afterEach(() => {
  if (originalDbUrl === undefined) delete process.env.SUPABASE_DATABASE_URL;
  else process.env.SUPABASE_DATABASE_URL = originalDbUrl;
  if (originalRootCert === undefined) delete process.env.DB_SSL_ROOT_CERT;
  else process.env.DB_SSL_ROOT_CERT = originalRootCert;
  consoleErrorSpy.mockRestore();
  if (readFileSpy) readFileSpy.mockRestore();
  __resetPool();
});

describe("resolveSslConfig", () => {
  it("DB_SSL_ROOT_CERT set + valid PEM → ssl.ca populated, rejectUnauthorized true", async () => {
    process.env.DB_SSL_ROOT_CERT = "/certs/supabase.pem";
    readFileSpy = vi.spyOn(fsPromises, "readFile").mockResolvedValue(VALID_PEM);
    const ssl = await resolveSslConfig();
    expect(ssl.rejectUnauthorized).toBe(true);
    expect("ca" in ssl && ssl.ca).toBe(VALID_PEM);
  });

  it("DB_SSL_ROOT_CERT unset → no ca, rejectUnauthorized true", async () => {
    delete process.env.DB_SSL_ROOT_CERT;
    const ssl = await resolveSslConfig();
    expect(ssl.rejectUnauthorized).toBe(true);
    expect("ca" in ssl).toBe(false);
  });

  it("rejectUnauthorized is true in all paths (CA-set, CA-unset, CA-invalid)", async () => {
    delete process.env.DB_SSL_ROOT_CERT;
    const unset = await resolveSslConfig();
    expect(unset.rejectUnauthorized).toBe(true);

    process.env.DB_SSL_ROOT_CERT = "/certs/supabase.pem";
    readFileSpy = vi.spyOn(fsPromises, "readFile").mockResolvedValue(VALID_PEM);
    const set = await resolveSslConfig();
    expect(set.rejectUnauthorized).toBe(true);

    readFileSpy.mockResolvedValue("not a pem");
    await expect(resolveSslConfig()).rejects.toMatchObject({ failureCategory: "env_malformed" });
  });
});

describe("loadRootCert", () => {
  it("nonexistent path → fail-fast env_malformed, no insecure fallback", async () => {
    const err = Object.assign(new Error("ENOENT"), { code: "ENOENT" });
    readFileSpy = vi.spyOn(fsPromises, "readFile").mockRejectedValue(err);
    await expect(loadRootCert("/nonexistent/cert.pem")).rejects.toMatchObject({
      failureCategory: "env_malformed",
      code: "database_unavailable",
    });
  });

  it("permission denied → fail-fast env_malformed", async () => {
    const err = Object.assign(new Error("EACCES"), { code: "EACCES" });
    readFileSpy = vi.spyOn(fsPromises, "readFile").mockRejectedValue(err);
    await expect(loadRootCert("/locked/cert.pem")).rejects.toMatchObject({ failureCategory: "env_malformed" });
  });

  it("invalid PEM → fail-fast env_malformed", async () => {
    readFileSpy = vi.spyOn(fsPromises, "readFile").mockResolvedValue("this is not a certificate");
    await expect(loadRootCert("/certs/bad.pem")).rejects.toMatchObject({ failureCategory: "env_malformed" });
  });

  it("error message does NOT echo file contents", async () => {
    const sentinel = "PEM_CONTENT_SENTINEL_777";
    readFileSpy = vi.spyOn(fsPromises, "readFile").mockResolvedValue(sentinel);
    await expect(loadRootCert("/certs/leak.pem")).rejects.toSatisfy((err: unknown) => {
      const msg = err instanceof Error ? err.message : "";
      return !msg.includes(sentinel);
    });
    for (const call of consoleErrorSpy.mock.calls) {
      expect(JSON.stringify(call)).not.toContain(sentinel);
    }
  });
});

describe("detectSslConflict", () => {
  it("sslrootcert in URL + DB_SSL_ROOT_CERT set → conflict error", () => {
    const url = "postgres://u:p@host.supabase.com:5432/postgres?sslmode=require&sslrootcert=/a.pem";
    expect(() => detectSslConflict(url, "/b.pem")).toThrow(/Conflicting certificate sources/);
  });

  it("sslmode=disable + DB_SSL_ROOT_CERT set → conflict error", () => {
    const url = "postgres://u:p@host.supabase.com:5432/postgres?sslmode=disable";
    expect(() => detectSslConflict(url, "/b.pem")).toThrow(/conflicts with strict TLS/);
  });

  it("no conflict when DB_SSL_ROOT_CERT unset", () => {
    const url = "postgres://u:p@host.supabase.com:5432/postgres?sslmode=disable&sslrootcert=/a.pem";
    expect(() => detectSslConflict(url, undefined)).not.toThrow();
  });
});

describe("classifyDbError — TLS classification", () => {
  it("SELF_SIGNED_CERT_IN_CHAIN → tls_error", () => {
    const err = Object.assign(new Error("self signed certificate in certificate chain"), { code: "SELF_SIGNED_CERT_IN_CHAIN" });
    expect(classifyDbError(err)).toBe("tls_error");
  });

  it("UNABLE_TO_VERIFY_LEAF_SIGNATURE → tls_error", () => {
    const err = Object.assign(new Error("unable to verify leaf signature"), { code: "UNABLE_TO_VERIFY_LEAF_SIGNATURE" });
    expect(classifyDbError(err)).toBe("tls_error");
  });

  it("CERT_HAS_EXPIRED → tls_error", () => {
    const err = Object.assign(new Error("certificate has expired"), { code: "CERT_HAS_EXPIRED" });
    expect(classifyDbError(err)).toBe("tls_error");
  });

  it("CERT_NOT_YET_VALID → tls_error", () => {
    const err = Object.assign(new Error("certificate is not yet valid"), { code: "CERT_NOT_YET_VALID" });
    expect(classifyDbError(err)).toBe("tls_error");
  });

  it("CERT_SIGNATURE_FAILURE (pattern) → tls_error", () => {
    const err = Object.assign(new Error("signature failure"), { code: "CERT_SIGNATURE_FAILURE" });
    expect(classifyDbError(err)).toBe("tls_error");
  });

  it("ERR_TLS_* (pattern) → tls_error", () => {
    const err = Object.assign(new Error("tls error"), { code: "ERR_TLS_CERT_ERROR" });
    expect(classifyDbError(err)).toBe("tls_error");
  });

  it("TLS code NOT classified as sql_error", () => {
    const err = Object.assign(new Error("self signed"), { code: "SELF_SIGNED_CERT_IN_CHAIN" });
    expect(classifyDbError(err)).not.toBe("sql_error");
  });

  it("existing classifications unchanged", () => {
    expect(classifyDbError(Object.assign(new Error("refused"), { code: "ECONNREFUSED" }))).toBe("network_unreachable");
    expect(classifyDbError(Object.assign(new Error("timeout"), { code: "57014" }))).toBe("timeout");
    expect(classifyDbError(new Error("syntax error"))).toBe("sql_error");
  });
});

describe("operatorHintFor — tls_error", () => {
  it("tls_error mentions DB_SSL_ROOT_CERT + certificate", () => {
    const hint = operatorHintFor("tls_error");
    expect(hint).toContain("DB_SSL_ROOT_CERT");
    expect(hint.toLowerCase()).toContain("certificate");
  });
});

describe("categorizedDbError — diagnostics", () => {
  it("causeCode retained on DomainError", () => {
    const original = Object.assign(new Error("self signed"), { code: "SELF_SIGNED_CERT_IN_CHAIN" });
    const err = categorizedDbError("tls_error", original);
    expect((err as { causeCode?: string }).causeCode).toBe("SELF_SIGNED_CERT_IN_CHAIN");
    expect((err as { cause?: unknown }).cause).toBe(original);
  });

  it("causeCode non-enumerable (not in JSON)", () => {
    const original = Object.assign(new Error("self signed"), { code: "SELF_SIGNED_CERT_IN_CHAIN" });
    const err = categorizedDbError("tls_error", original);
    const json = JSON.stringify(err);
    expect(json).not.toContain("causeCode");
    expect(json).not.toContain("cause");
  });

  it("structured log emitted with original code", () => {
    const original = Object.assign(new Error("self signed"), { code: "SELF_SIGNED_CERT_IN_CHAIN" });
    categorizedDbError("tls_error", original);
    const logged = JSON.stringify(consoleErrorSpy.mock.calls);
    expect(logged).toContain("SELF_SIGNED_CERT_IN_CHAIN");
    expect(logged).toContain("db.tls.cert_verification_failed");
  });
});

describe("no secret leakage", () => {
  it("PEM contents never in logs", async () => {
    const sentinel = "PEM_LEAK_SENTINEL_42";
    readFileSpy = vi.spyOn(fsPromises, "readFile").mockResolvedValue(sentinel);
    process.env.DB_SSL_ROOT_CERT = "/certs/leak.pem";
    process.env.SUPABASE_DATABASE_URL = VALID_URL;
    await expect(getPool()).rejects.toBeDefined();
    for (const call of consoleErrorSpy.mock.calls) {
      expect(JSON.stringify(call)).not.toContain(sentinel);
    }
  });

  it("DATABASE_URL never in logs", async () => {
    const sentinel = "URL_PASS_SENTINEL_99";
    process.env.SUPABASE_DATABASE_URL = `postgres://postgres.abcdefghijklmno:${sentinel}@aws-1-eu-west-1.pooler.supabase.com:5432/postgres?sslmode=require`;
    mockQuery.mockRejectedValue(new TypeError("fetch failed"));
    await expect(getPool()).rejects.toMatchObject({ failureCategory: "network_unreachable" });
    for (const call of consoleErrorSpy.mock.calls) {
      expect(JSON.stringify(call)).not.toContain(sentinel);
    }
  });

  it("DB_SSL_ROOT_CERT raw value redacted from log context", () => {
    const sentinel = "CERT_PATH_SENTINEL_55";
    process.env.DB_SSL_ROOT_CERT = sentinel;
    const original = Object.assign(new Error("self signed"), { code: "SELF_SIGNED_CERT_IN_CHAIN" });
    categorizedDbError("tls_error", original);
    for (const call of consoleErrorSpy.mock.calls) {
      expect(JSON.stringify(call)).not.toContain(sentinel);
    }
  });
});

describe("client response", () => {
  it("no failureCategory, causeCode, cause, or diagnostic in toProblem body", () => {
    const original = Object.assign(new Error("self signed"), { code: "SELF_SIGNED_CERT_IN_CHAIN" });
    const err = categorizedDbError("tls_error", original);
    const response = toProblem(err);
    return response.json().then((body) => {
      expect(body).not.toHaveProperty("failureCategory");
      expect(body).not.toHaveProperty("causeCode");
      expect(body).not.toHaveProperty("cause");
      expect(body).not.toHaveProperty("diagnostic");
    });
  });
});

describe("probe path", () => {
  it("TLS error during probe classified as tls_error", async () => {
    process.env.SUPABASE_DATABASE_URL = VALID_URL;
    mockQuery.mockRejectedValue(
      Object.assign(new Error("self signed certificate in certificate chain"), { code: "SELF_SIGNED_CERT_IN_CHAIN" }),
    );
    await expect(getPool()).rejects.toMatchObject({ failureCategory: "tls_error" });
  });
});

describe("strict-verification invariant", () => {
  it("rejectUnauthorized never false across all paths", async () => {
    delete process.env.DB_SSL_ROOT_CERT;
    const unset = await resolveSslConfig();
    expect(unset.rejectUnauthorized).toBe(true);

    process.env.DB_SSL_ROOT_CERT = "/certs/supabase.pem";
    readFileSpy = vi.spyOn(fsPromises, "readFile").mockResolvedValue(VALID_PEM);
    const set = await resolveSslConfig();
    expect(set.rejectUnauthorized).toBe(true);

    expect(() => detectSslConflict("postgres://u:p@h.supabase.com:5432/postgres?sslmode=disable", "/c.pem")).toThrow();
  });
});