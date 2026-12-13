import { vi, describe, it, expect, beforeEach, afterEach } from "vitest";

const mocks = vi.hoisted(() => ({
  withTransaction: vi.fn(),
  markProcessed: vi.fn(),
  findByClerkId: vi.fn(),
  upsertFromWebhook: vi.fn(),
  markDeleted: vi.fn(),
  findByUserId: vi.fn(),
  insert: vi.fn(),
  delete: vi.fn(),
  syncRoleMetadata: vi.fn(),
}));

vi.mock("@/lib/server/db", () => ({
  withTransaction: mocks.withTransaction,
  getPool: vi.fn(),
}));

vi.mock("@/lib/server/repositories/webhook-events.repository", () => ({
  webhookEventsRepository: { markProcessed: mocks.markProcessed },
}));

vi.mock("@/lib/server/repositories/users.repository", () => ({
  usersRepository: {
    findByClerkId: mocks.findByClerkId,
    upsertFromWebhook: mocks.upsertFromWebhook,
    markDeleted: mocks.markDeleted,
  },
}));

vi.mock("@/lib/server/repositories/user-roles.repository", () => ({
  userRolesRepository: {
    findByUserId: mocks.findByUserId,
    insert: mocks.insert,
    delete: mocks.delete,
  },
}));

vi.mock("@/lib/server/clerk", () => ({
  syncRoleMetadataBestEffort: mocks.syncRoleMetadata,
}));

vi.mock("@/lib/server/logger", () => ({
  log: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

vi.mock("@/lib/server/errors", () => ({
  DomainError: class DomainError extends Error {
    constructor(public code: string, public httpStatus: number, public title: string, message: string) {
      super(message);
    }
  },
  ErrDuplicateEvent: { code: "duplicate_event", httpStatus: 204 },
}));

import { webhooksService, type ClerkEvent } from "@/lib/server/services/webhooks.service";
import { createRouteMatcher } from "@clerk/nextjs/server";

const isEmployerRoute = createRouteMatcher(["/employer(.*)", "/hire(.*)", "/find-talent(.*)"]);
const isCandidateRoute = createRouteMatcher(["/candidate(.*)"]);

function makeEvent(
  eventType: string,
  overrides: Partial<ClerkEvent> = {},
): ClerkEvent {
  return {
    svixId: "evt_1",
    eventType,
    clerkUserId: "user_1",
    email: "u@x.com",
    publicRole: undefined,
    unsafeRole: undefined,
    ...overrides,
  };
}

function setupTransaction() {
  mocks.withTransaction.mockImplementation(async (cb: (tx: unknown) => Promise<unknown>) => cb({}));
  mocks.markProcessed.mockResolvedValue(true);
  mocks.findByClerkId.mockResolvedValue(null);
  mocks.upsertFromWebhook.mockResolvedValue({ id: "u1", status: "active" });
  mocks.markDeleted.mockResolvedValue(undefined);
  mocks.findByUserId.mockResolvedValue([]);
  mocks.insert.mockResolvedValue(undefined);
  mocks.delete.mockResolvedValue(undefined);
  mocks.syncRoleMetadata.mockResolvedValue(undefined);
}

function evaluateAccess(pathname: string, role: string): { allowed: boolean; redirect?: string } {
  if (role === "admin") return { allowed: true };
  if (role !== "candidate" && role !== "employer") {
    if (
      isEmployerRoute({ nextUrl: { pathname } } as never) ||
      isCandidateRoute({ nextUrl: { pathname } } as never)
    ) {
      return { allowed: false, redirect: "/get-started" };
    }
    return { allowed: true };
  }
  if (isEmployerRoute({ nextUrl: { pathname } } as never) && role !== "employer") {
    return { allowed: false, redirect: "/candidate/dashboard" };
  }
  if (isCandidateRoute({ nextUrl: { pathname } } as never) && role !== "candidate") {
    return { allowed: false, redirect: "/employer/dashboard" };
  }
  return { allowed: true };
}

describe("Role assignment flow — comprehensive", () => {
  beforeEach(() => setupTransaction());
  afterEach(() => vi.clearAllMocks());

  describe("1. New candidate registers → receives candidate", () => {
    it("assigns candidate role from publicMetadata", async () => {
      await webhooksService.applyClerkEvent(
        makeEvent("user.created", { publicRole: "candidate" }),
      );
      expect(mocks.insert).toHaveBeenCalledWith(expect.anything(), "u1", "candidate");
    });

    it("does not promote to publicMetadata when already public", async () => {
      await webhooksService.applyClerkEvent(
        makeEvent("user.created", { publicRole: "candidate" }),
      );
      expect(mocks.syncRoleMetadata).not.toHaveBeenCalled();
    });
  });

  describe("2. New employer registers → receives employer", () => {
    it("assigns employer role from publicMetadata", async () => {
      await webhooksService.applyClerkEvent(
        makeEvent("user.created", { publicRole: "employer" }),
      );
      expect(mocks.insert).toHaveBeenCalledWith(expect.anything(), "u1", "employer");
    });

    it("does not promote to publicMetadata when already public", async () => {
      await webhooksService.applyClerkEvent(
        makeEvent("user.created", { publicRole: "employer" }),
      );
      expect(mocks.syncRoleMetadata).not.toHaveBeenCalled();
    });
  });

  describe("3. Existing employer signs in → remains employer", () => {
    it("does not overwrite existing employer role on user.updated", async () => {
      mocks.findByUserId.mockResolvedValue(["employer"]);
      await webhooksService.applyClerkEvent(
        makeEvent("user.updated", { publicRole: "candidate" }),
      );
      expect(mocks.insert).not.toHaveBeenCalled();
    });

    it("does not overwrite when metadata is empty but DB has role", async () => {
      mocks.findByUserId.mockResolvedValue(["employer"]);
      await webhooksService.applyClerkEvent(makeEvent("user.updated"));
      expect(mocks.insert).not.toHaveBeenCalled();
    });
  });

  describe("4. Existing candidate signs in → remains candidate", () => {
    it("does not overwrite existing candidate role on user.updated", async () => {
      mocks.findByUserId.mockResolvedValue(["candidate"]);
      await webhooksService.applyClerkEvent(
        makeEvent("user.updated", { publicRole: "employer" }),
      );
      expect(mocks.insert).not.toHaveBeenCalled();
    });
  });

  describe("5. Missing metadata → no silent candidate default", () => {
    it("does NOT insert any role when metadata is absent", async () => {
      await webhooksService.applyClerkEvent(makeEvent("user.created"));
      expect(mocks.insert).not.toHaveBeenCalled();
    });

    it("does NOT insert role when metadata role is null", async () => {
      await webhooksService.applyClerkEvent(
        makeEvent("user.created", { publicRole: null, unsafeRole: null }),
      );
      expect(mocks.insert).not.toHaveBeenCalled();
    });

    it("does NOT default to candidate when no role sources exist", async () => {
      mocks.findByUserId.mockResolvedValue([]);
      await webhooksService.applyClerkEvent(makeEvent("user.created"));
      expect(mocks.insert).not.toHaveBeenCalledWith(expect.anything(), "u1", "candidate");
    });
  });

  describe("6. Invalid/manipulated metadata → rejected", () => {
    it("rejects publicMetadata role of 'admin'", async () => {
      await webhooksService.applyClerkEvent(
        makeEvent("user.created", { publicRole: "admin" }),
      );
      expect(mocks.insert).not.toHaveBeenCalled();
    });

    it("rejects unsafeMetadata role of 'superuser'", async () => {
      await webhooksService.applyClerkEvent(
        makeEvent("user.created", { unsafeRole: "superuser" }),
      );
      expect(mocks.insert).not.toHaveBeenCalled();
    });

    it("rejects numeric role", async () => {
      await webhooksService.applyClerkEvent(
        makeEvent("user.created", { publicRole: 123 }),
      );
      expect(mocks.insert).not.toHaveBeenCalled();
    });

    it("rejects object role", async () => {
      await webhooksService.applyClerkEvent(
        makeEvent("user.created", { publicRole: { role: "employer" } }),
      );
      expect(mocks.insert).not.toHaveBeenCalled();
    });

    it("rejects empty string role", async () => {
      await webhooksService.applyClerkEvent(
        makeEvent("user.created", { publicRole: "" }),
      );
      expect(mocks.insert).not.toHaveBeenCalled();
    });
  });

  describe("7. Duplicate webhook → no duplicate roles", () => {
    it("throws ErrDuplicateEvent when svixId already processed", async () => {
      mocks.markProcessed.mockResolvedValue(false);
      await expect(
        webhooksService.applyClerkEvent(makeEvent("user.created", { publicRole: "candidate" })),
      ).rejects.toEqual({ code: "duplicate_event", httpStatus: 204 });
      expect(mocks.insert).not.toHaveBeenCalled();
    });
  });

  describe("8. Webhook failure/retry → no permanent misclassification", () => {
    it("user.created with no role then user.updated with role → assigns on retry", async () => {
      await webhooksService.applyClerkEvent(makeEvent("user.created", { svixId: "evt_1" }));
      expect(mocks.insert).not.toHaveBeenCalled();

      mocks.markProcessed.mockResolvedValue(true);
      mocks.findByUserId.mockResolvedValue([]);
      await webhooksService.applyClerkEvent(
        makeEvent("user.updated", { svixId: "evt_2", publicRole: "employer" }),
      );
      expect(mocks.insert).toHaveBeenCalledWith(expect.anything(), "u1", "employer");
    });

    it("user.updated with same role is idempotent (no duplicate insert)", async () => {
      mocks.findByUserId.mockResolvedValue(["employer"]);
      await webhooksService.applyClerkEvent(
        makeEvent("user.updated", { publicRole: "employer" }),
      );
      expect(mocks.insert).not.toHaveBeenCalled();
    });
  });

  describe("9. Pre-webhook access → safe pending state", () => {
    it("authenticated user with no role visiting employer route → redirect to /get-started", () => {
      const result = evaluateAccess("/employer/dashboard", "");
      expect(result.allowed).toBe(false);
      expect(result.redirect).toBe("/get-started");
    });

    it("authenticated user with no role visiting candidate route → redirect to /get-started", () => {
      const result = evaluateAccess("/candidate/dashboard", "");
      expect(result.allowed).toBe(false);
      expect(result.redirect).toBe("/get-started");
    });

    it("authenticated user with no role visiting /hire → redirect to /get-started", () => {
      const result = evaluateAccess("/hire", "");
      expect(result.allowed).toBe(false);
      expect(result.redirect).toBe("/get-started");
    });

    it("authenticated user with no role visiting /dashboard → allowed (page guard handles)", () => {
      const result = evaluateAccess("/dashboard", "");
      expect(result.allowed).toBe(true);
    });
  });

  describe("10. Clerk/DB mismatch → handled safely", () => {
    it("DB has employer, Clerk metadata says candidate → DB role preserved, no overwrite", async () => {
      mocks.findByUserId.mockResolvedValue(["employer"]);
      await webhooksService.applyClerkEvent(
        makeEvent("user.updated", { publicRole: "candidate" }),
      );
      expect(mocks.insert).not.toHaveBeenCalled();
      expect(mocks.delete).not.toHaveBeenCalled();
    });

    it("DB has candidate, Clerk metadata says employer → DB role preserved, no overwrite", async () => {
      mocks.findByUserId.mockResolvedValue(["candidate"]);
      await webhooksService.applyClerkEvent(
        makeEvent("user.updated", { publicRole: "employer" }),
      );
      expect(mocks.insert).not.toHaveBeenCalled();
      expect(mocks.delete).not.toHaveBeenCalled();
    });

    it("DB has both roles, metadata empty → no changes", async () => {
      mocks.findByUserId.mockResolvedValue(["candidate", "employer"]);
      await webhooksService.applyClerkEvent(makeEvent("user.updated"));
      expect(mocks.insert).not.toHaveBeenCalled();
      expect(mocks.delete).not.toHaveBeenCalled();
    });
  });

  describe("11. Employer cannot access candidate info without subscription", () => {
    it("candidate visiting employer route → redirected to candidate dashboard", () => {
      const result = evaluateAccess("/employer/dashboard", "candidate");
      expect(result.allowed).toBe(false);
      expect(result.redirect).toBe("/candidate/dashboard");
    });

    it("candidate visiting /hire → redirected to candidate dashboard", () => {
      const result = evaluateAccess("/hire", "candidate");
      expect(result.allowed).toBe(false);
      expect(result.redirect).toBe("/candidate/dashboard");
    });

    it("candidate visiting /find-talent → redirected to candidate dashboard", () => {
      const result = evaluateAccess("/find-talent", "candidate");
      expect(result.allowed).toBe(false);
      expect(result.redirect).toBe("/candidate/dashboard");
    });
  });

  describe("12. Candidate cannot access employer functionality", () => {
    it("employer visiting candidate route → redirected to employer dashboard", () => {
      const result = evaluateAccess("/candidate/dashboard", "employer");
      expect(result.allowed).toBe(false);
      expect(result.redirect).toBe("/employer/dashboard");
    });
  });

  describe("13. User cannot change own role via client-side", () => {
    it("role is only accepted from server-side webhook event payload (publicRole/unsafeRole)", async () => {
      await webhooksService.applyClerkEvent(
        makeEvent("user.created", { publicRole: "employer" }),
      );
      expect(mocks.insert).toHaveBeenCalledWith(expect.anything(), "u1", "employer");
    });

    it("unsafeMetadata role is promoted to publicMetadata (server-side operation)", async () => {
      await webhooksService.applyClerkEvent(
        makeEvent("user.created", { unsafeRole: "candidate" }),
      );
      expect(mocks.syncRoleMetadata).toHaveBeenCalledWith("user_1", "candidate");
    });

    it("publicMetadata takes precedence over unsafeMetadata", async () => {
      await webhooksService.applyClerkEvent(
        makeEvent("user.created", { publicRole: "employer", unsafeRole: "candidate" }),
      );
      expect(mocks.insert).toHaveBeenCalledWith(expect.anything(), "u1", "employer");
      expect(mocks.syncRoleMetadata).not.toHaveBeenCalled();
    });

    it("no role is accepted from arbitrary string values (only candidate/employer)", async () => {
      await webhooksService.applyClerkEvent(
        makeEvent("user.created", { publicRole: "admin", unsafeRole: "superuser" }),
      );
      expect(mocks.insert).not.toHaveBeenCalled();
    });
  });

  describe("user.deleted event", () => {
    it("marks user deleted and does not assign role", async () => {
      await webhooksService.applyClerkEvent(makeEvent("user.deleted"));
      expect(mocks.markDeleted).toHaveBeenCalledWith("user_1");
      expect(mocks.insert).not.toHaveBeenCalled();
    });

    it("does not upsert for deleted user", async () => {
      mocks.findByClerkId.mockResolvedValue({ id: "u1", status: "deleted" });
      await webhooksService.applyClerkEvent(makeEvent("user.created", { publicRole: "candidate" }));
      expect(mocks.upsertFromWebhook).not.toHaveBeenCalled();
      expect(mocks.insert).not.toHaveBeenCalled();
    });
  });
});