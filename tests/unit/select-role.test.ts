import { vi, describe, it, expect, beforeEach } from "vitest";

const mocks = vi.hoisted(() => {
  class DomainError extends Error {
    constructor(
      public code: string,
      public httpStatus: number,
      public title: string,
      message: string,
    ) {
      super(message);
      this.name = "DomainError";
    }
  }
  return {
    requireAuth: vi.fn(),
    currentUser: vi.fn(),
    resolveAdminStatus: vi.fn(),
    findByUserId: vi.fn(),
    insert: vi.fn(),
    syncRoleMetadataBestEffort: vi.fn(),
    rateLimit: vi.fn(),
    redirect: vi.fn(),
    headers: vi.fn(),
    DomainError,
    ErrUnauthenticated: new DomainError("unauthorized", 401, "Unauthorized", "A valid session token is required."),
    ErrForbidden: new DomainError("forbidden", 403, "Forbidden", "You do not have permission."),
    ErrDatabaseUnavailable: new DomainError("database_unavailable", 503, "Database unavailable", "The database could not be reached."),
  };
});

vi.mock("@/lib/server/auth/require-auth", () => ({
  requireAuth: mocks.requireAuth,
}));

vi.mock("@clerk/nextjs/server", () => ({
  currentUser: mocks.currentUser,
}));

vi.mock("@/lib/server/auth/admin-status", () => ({
  resolveAdminStatus: mocks.resolveAdminStatus,
}));

vi.mock("@/lib/server/repositories/user-roles.repository", () => ({
  userRolesRepository: {
    findByUserId: mocks.findByUserId,
    insert: mocks.insert,
  },
}));

vi.mock("@/lib/server/clerk", () => ({
  syncRoleMetadataBestEffort: mocks.syncRoleMetadataBestEffort,
}));

vi.mock("@/lib/server/rate-limit", () => ({
  rateLimit: mocks.rateLimit,
}));

vi.mock("next/headers", () => ({
  headers: mocks.headers,
}));

vi.mock("next/navigation", () => ({
  redirect: mocks.redirect,
}));

vi.mock("@/lib/server/logger", () => ({
  log: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

vi.mock("@/lib/server/errors", () => ({
  DomainError: mocks.DomainError,
  ErrUnauthenticated: mocks.ErrUnauthenticated,
  ErrForbidden: mocks.ErrForbidden,
  ErrDatabaseUnavailable: mocks.ErrDatabaseUnavailable,
}));

import { selectRole } from "@/lib/server/actions/onboarding";

const principal = {
  userId: "supa_1",
  clerkUserId: "user_1",
  email: "u@x.com",
  roles: [] as string[],
};

function formData(account: string): FormData {
  const fd = new FormData();
  fd.set("account", account);
  return fd;
}

function setupRedirectThrow() {
  mocks.redirect.mockImplementation((url: string) => {
    const err = new Error(`redirect:${url}`);
    (err as unknown as { digest: string }).digest = `REDIRECT:${url}`;
    throw err;
  });
}

function expectRedirect(url: string) {
  expect(mocks.redirect).toHaveBeenCalledWith(url);
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.headers.mockResolvedValue(new Headers());
  mocks.rateLimit.mockResolvedValue({ allowed: true, retryAfter: 0 });
  mocks.requireAuth.mockResolvedValue({ ...principal });
  mocks.currentUser.mockResolvedValue(null);
  mocks.resolveAdminStatus.mockReturnValue({ kind: "not_admin", source: "db_user_roles" });
  mocks.findByUserId.mockResolvedValue([]);
  mocks.insert.mockResolvedValue(undefined);
  mocks.syncRoleMetadataBestEffort.mockResolvedValue(undefined);
  setupRedirectThrow();
});

describe("selectRole server action", () => {
  describe("rejects invalid account", () => {
    it("rejects account='admin'", async () => {
      const result = await selectRole(formData("admin"));
      expect(result.ok).toBe(false);
      expect(mocks.insert).not.toHaveBeenCalled();
    });

    it("rejects account='superuser'", async () => {
      const result = await selectRole(formData("superuser"));
      expect(result.ok).toBe(false);
      expect(mocks.insert).not.toHaveBeenCalled();
    });

    it("rejects empty account", async () => {
      const result = await selectRole(formData(""));
      expect(result.ok).toBe(false);
      expect(mocks.insert).not.toHaveBeenCalled();
    });

    it("rejects non-string account (number passed via FormData)", async () => {
      const fd = new FormData();
      fd.append("account", "123");
      const result = await selectRole(fd);
      expect(result.ok).toBe(false);
      expect(mocks.insert).not.toHaveBeenCalled();
    });
  });

  describe("rejects admin", () => {
    it("redirects to /admin when resolveAdminStatus is admin", async () => {
      mocks.resolveAdminStatus.mockReturnValue({ kind: "admin", source: "db_user_roles" });
      await expect(selectRole(formData("candidate"))).rejects.toThrow();
      expectRedirect("/admin");
      expect(mocks.insert).not.toHaveBeenCalled();
    });
  });

  describe("idempotent on existing role", () => {
    it("redirects to /profile when a role already exists (no second insert)", async () => {
      mocks.findByUserId.mockResolvedValue(["candidate"]);
      await expect(selectRole(formData("employer"))).rejects.toThrow();
      expectRedirect("/profile");
      expect(mocks.insert).not.toHaveBeenCalled();
    });
  });

  describe("persists role and mirrors metadata", () => {
    it("inserts role, syncs Clerk metadata, and redirects to /get-started/candidate", async () => {
      await expect(selectRole(formData("candidate"))).rejects.toThrow();
      expect(mocks.insert).toHaveBeenCalledWith(null, "supa_1", "candidate");
      expect(mocks.syncRoleMetadataBestEffort).toHaveBeenCalledWith("user_1", "candidate");
      expectRedirect("/get-started/candidate");
    });

    it("inserts employer role and syncs metadata", async () => {
      await expect(selectRole(formData("employer"))).rejects.toThrow();
      expect(mocks.insert).toHaveBeenCalledWith(null, "supa_1", "employer");
      expect(mocks.syncRoleMetadataBestEffort).toHaveBeenCalledWith("user_1", "employer");
      expectRedirect("/get-started/employer");
    });
  });

  describe("fail closed on DB outage", () => {
    it("returns error when insert throws ErrDatabaseUnavailable (no metadata sync)", async () => {
      mocks.insert.mockRejectedValue(mocks.ErrDatabaseUnavailable);
      const result = await selectRole(formData("candidate"));
      expect(result.ok).toBe(false);
      expect(mocks.syncRoleMetadataBestEffort).not.toHaveBeenCalled();
    });

    it("returns error when findByUserId throws ErrDatabaseUnavailable", async () => {
      mocks.findByUserId.mockRejectedValue(mocks.ErrDatabaseUnavailable);
      const result = await selectRole(formData("candidate"));
      expect(result.ok).toBe(false);
      expect(mocks.insert).not.toHaveBeenCalled();
    });
  });

  describe("unauthenticated", () => {
    it("redirects to /sign-in when requireAuth throws ErrUnauthenticated", async () => {
      mocks.requireAuth.mockRejectedValue(mocks.ErrUnauthenticated);
      await expect(selectRole(formData("candidate"))).rejects.toThrow();
      expectRedirect("/sign-in");
      expect(mocks.insert).not.toHaveBeenCalled();
    });
  });

  describe("rate limiting", () => {
    it("returns error when rate limit is exceeded", async () => {
      mocks.rateLimit.mockResolvedValue({ allowed: false, retryAfter: 60 });
      const result = await selectRole(formData("candidate"));
      expect(result.ok).toBe(false);
      expect(mocks.insert).not.toHaveBeenCalled();
    });
  });
});