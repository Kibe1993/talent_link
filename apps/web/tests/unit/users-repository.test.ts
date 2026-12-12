import { vi, describe, it, expect, beforeEach, afterEach } from "vitest";

const { mockGetPool } = vi.hoisted(() => ({
  mockGetPool: vi.fn(),
}));

vi.mock("@/lib/server/db", () => ({
  getPool: mockGetPool,
  pgErrorCode: (err: unknown): string | undefined => {
    if (err !== null && typeof err === "object" && "code" in err) {
      const code = (err as { code: unknown }).code;
      if (typeof code === "string") return code;
    }
    return undefined;
  },
}));

vi.mock("@/lib/server/logger", () => ({
  log: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

import { usersRepository } from "@/lib/server/repositories/users.repository";
import { ErrEmailConflict, ErrDatabaseUnavailable, DomainError } from "@/lib/server/errors";

function pgError(code: string): { code: string; message: string } {
  return { code, message: `PG error ${code}` };
}

describe("Bug 2: upsertFromWebhook email conflict handling", () => {
  beforeEach(() => {
    mockGetPool.mockReset();
  });

  afterEach(() => vi.clearAllMocks());

  it("throws ErrEmailConflict on PG 23505 (unique_violation)", async () => {
    const fakePool = { query: vi.fn().mockRejectedValue(pgError("23505")) };
    mockGetPool.mockResolvedValue(fakePool);

    let caught: unknown;
    try {
      await usersRepository.upsertFromWebhook(null, "user_1", "test@example.com");
    } catch (err) {
      caught = err;
    }
    expect(caught).toBe(ErrEmailConflict);
    expect((caught as DomainError).code).toBe("email_conflict");
    expect((caught as DomainError).httpStatus).toBe(409);
  });

  it("throws ErrDatabaseUnavailable on non-23505 DB error", async () => {
    const fakePool = { query: vi.fn().mockRejectedValue(new Error("connection refused")) };
    mockGetPool.mockResolvedValue(fakePool);

    let caught: unknown;
    try {
      await usersRepository.upsertFromWebhook(null, "user_1", "test@example.com");
    } catch (err) {
      caught = err;
    }
    expect(caught).toBe(ErrDatabaseUnavailable);
  });

  it("re-throws DomainError with database_unavailable code as-is", async () => {
    const categorized = new DomainError("database_unavailable", 503, "Database unavailable", "The database could not be reached.");
    Object.defineProperty(categorized, "failureCategory", { value: "timeout", enumerable: false });
    const fakePool = { query: vi.fn().mockRejectedValue(categorized) };
    mockGetPool.mockResolvedValue(fakePool);

    let caught: unknown;
    try {
      await usersRepository.upsertFromWebhook(null, "user_1", "test@example.com");
    } catch (err) {
      caught = err;
    }
    expect(caught).toBe(categorized);
    expect((caught as { failureCategory: string }).failureCategory).toBe("timeout");
  });

  it("error message does NOT contain the conflicting email value", async () => {
    const fakePool = { query: vi.fn().mockRejectedValue(pgError("23505")) };
    mockGetPool.mockResolvedValue(fakePool);

    let caught: unknown;
    try {
      await usersRepository.upsertFromWebhook(null, "user_1", "secret@example.com");
    } catch (err) {
      caught = err;
    }
    expect((caught as Error).message).not.toContain("secret@example.com");
  });
});