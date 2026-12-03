import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { mockAuth, mockCurrentUser, mockGetPool } = vi.hoisted(() => ({
  mockAuth: vi.fn(),
  mockCurrentUser: vi.fn(),
  mockGetPool: vi.fn(),
}));

vi.mock("@clerk/nextjs/server", () => ({
  auth: mockAuth,
  currentUser: mockCurrentUser,
}));

vi.mock("@/lib/server/db", () => ({
  getPool: mockGetPool,
  classifyDbError: (err: unknown) => {
    if (err instanceof Error && "failureCategory" in err) {
      return (err as { failureCategory: string }).failureCategory;
    }
    return "sql_error";
  },
  operatorHintFor: (cat: string) => `hint:${cat}`,
  __resetPool: () => {},
}));

import { buildPrincipal } from "@/lib/server/auth/principal";
import { DomainError, ErrDatabaseUnavailable, toProblem } from "@/lib/server/errors";

function categorizedDbError(failureCategory: string): DomainError {
  const err = new DomainError(
    "database_unavailable",
    503,
    "Database unavailable",
    "The database could not be reached.",
  );
  Object.defineProperty(err, "failureCategory", {
    value: failureCategory,
    enumerable: false,
    writable: false,
    configurable: false,
  });
  return err;
}

let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  mockAuth.mockReset();
  mockCurrentUser.mockReset();
  mockGetPool.mockReset();
  mockAuth.mockResolvedValue({ userId: "clerk_user_1" });
  mockCurrentUser.mockResolvedValue({
    emailAddresses: [{ emailAddress: "test@example.com" }],
  });
});

afterEach(() => {
  consoleErrorSpy.mockRestore();
});

describe("Bug 1: failureCategory propagation through buildPrincipal", () => {
  it("re-throws the categorized error with failureCategory intact (syncUser path)", async () => {
    const categorized = categorizedDbError("network_unreachable");
    mockGetPool.mockRejectedValue(categorized);

    let caught: unknown;
    try {
      await buildPrincipal();
    } catch (err) {
      caught = err;
    }
    expect(caught).toBe(categorized);
    expect((caught as { failureCategory: string }).failureCategory).toBe("network_unreachable");
  });

  it("re-throws the categorized error with failureCategory intact (loadRoles path)", async () => {
    const categorized = categorizedDbError("timeout");
    const fakePool = {
      query: vi.fn().mockResolvedValueOnce([{ id: "u1", status: "active" }]).mockRejectedValueOnce(categorized),
    };
    mockGetPool.mockResolvedValue(fakePool);

    let caught: unknown;
    try {
      await buildPrincipal();
    } catch (err) {
      caught = err;
    }
    expect(caught).toBe(categorized);
    expect((caught as { failureCategory: string }).failureCategory).toBe("timeout");
  });

  it("throws bare ErrDatabaseUnavailable (no failureCategory) for non-categorized errors", async () => {
    mockGetPool.mockRejectedValue(new Error("unexpected non-db error"));

    let caught: unknown;
    try {
      await buildPrincipal();
    } catch (err) {
      caught = err;
    }
    expect(caught).toBe(ErrDatabaseUnavailable);
    expect("failureCategory" in (caught as object)).toBe(false);
  });

  it("toProblem of the propagated categorized error omits failureCategory from client body", async () => {
    const categorized = categorizedDbError("env_missing");
    mockGetPool.mockRejectedValue(categorized);

    let caught: unknown;
    try {
      await buildPrincipal();
    } catch (err) {
      caught = err;
    }
    const response = toProblem(caught);
    const body = await response.json();
    expect(body).toMatchObject({ status: 503, code: "database_unavailable" });
    expect(body).not.toHaveProperty("failureCategory");
    expect(body).not.toHaveProperty("operatorHint");
  });

  it("ErrDatabaseUnavailable singleton is never mutated", async () => {
    const categorized = categorizedDbError("network_unreachable");
    mockGetPool.mockRejectedValue(categorized);
    try {
      await buildPrincipal();
    } catch {}
    expect("failureCategory" in ErrDatabaseUnavailable).toBe(false);
    expect(ErrDatabaseUnavailable.code).toBe("database_unavailable");
  });
});