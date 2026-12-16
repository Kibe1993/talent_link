import { describe, it, expect, vi, beforeEach } from "vitest";

const mocks = vi.hoisted(() => ({
  findById: vi.fn(),
  findByUserId: vi.fn(),
  insert: vi.fn(),
  deleteRole: vi.fn(),
  updateStatus: vi.fn(),
  listForAdmin: vi.fn(),
  countForAdmin: vi.fn(),
  countAdmins: vi.fn(),
  listByEntity: vi.fn(),
  insertWithinTx: vi.fn(),
  withTransaction: vi.fn(async (fn: (tx: unknown) => Promise<unknown>) => fn({ query: vi.fn() })),
}));

vi.mock("@/lib/server/db", () => ({
  withTransaction: mocks.withTransaction,
  getPool: vi.fn(),
}));

vi.mock("@/lib/server/repositories/users.repository", () => ({
  usersRepository: {
    findById: mocks.findById,
    findByClerkId: vi.fn(),
    findByEmail: vi.fn(),
    upsertFromWebhook: vi.fn(),
    updateStatus: mocks.updateStatus,
    markDeleted: vi.fn(),
    listAdminUsers: vi.fn(),
    listForAdmin: mocks.listForAdmin,
    countForAdmin: mocks.countForAdmin,
    countAdmins: mocks.countAdmins,
  },
}));

vi.mock("@/lib/server/repositories/user-roles.repository", () => ({
  userRolesRepository: {
    findByUserId: mocks.findByUserId,
    insert: mocks.insert,
    delete: mocks.deleteRole,
    deleteAllForUser: vi.fn(),
  },
}));

vi.mock("@/lib/server/repositories/audit-log.repository", () => ({
  auditLogRepository: {
    insertWithinTx: mocks.insertWithinTx,
    list: vi.fn(),
    countFiltered: vi.fn(),
    listByEntity: mocks.listByEntity,
  },
}));

vi.mock("@/lib/server/logger", () => ({
  log: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

const { findById, findByUserId, insert, deleteRole, updateStatus, listForAdmin, countForAdmin, countAdmins, listByEntity, insertWithinTx } = mocks;

import { adminService } from "@/lib/server/services/admin.service";
import { ErrCannotModifySelf, ErrNotFound, ErrAccountDeleted, ErrLastAdminProtection } from "@/lib/server/errors";
import type { Principal } from "@/lib/server/auth/principal";

function makePrincipal(userId = "admin-1"): Principal {
  return { userId, clerkUserId: "clerk-admin", email: "admin@test.com", roles: ["admin"] };
}

function makeUser(id: string, status = "active") {
  return { id, clerk_user_id: `clerk-${id}`, email: `${id}@test.com`, status, created_at: new Date(), updated_at: new Date() };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("adminService.listUsers", () => {
  it("calls all three repository methods and returns { items, total, adminCount }", async () => {
    listForAdmin.mockResolvedValue([]);
    countForAdmin.mockResolvedValue(5);
    countAdmins.mockResolvedValue(2);
    const result = await adminService.listUsers("", "", "", 20, 0);
    expect(listForAdmin).toHaveBeenCalledWith("", "", "", 20, 0);
    expect(countForAdmin).toHaveBeenCalledWith("", "", "");
    expect(countAdmins).toHaveBeenCalled();
    expect(result).toEqual({ items: [], total: 5, adminCount: 2 });
  });
});

describe("adminService.getUserDetail", () => {
  it("throws ErrNotFound when user does not exist", async () => {
    findById.mockResolvedValue(null);
    await expect(adminService.getUserDetail("missing")).rejects.toBe(ErrNotFound);
  });

  it("returns user, roles, and audit log", async () => {
    findById.mockResolvedValue(makeUser("u1"));
    findByUserId.mockResolvedValue(["candidate"]);
    listByEntity.mockResolvedValue([]);
    const result = await adminService.getUserDetail("u1");
    expect(result.user.id).toBe("u1");
    expect(result.roles).toEqual(["candidate"]);
    expect(result.auditLog).toEqual([]);
  });
});

describe("adminService.grantAdmin", () => {
  it("throws ErrNotFound when user does not exist", async () => {
    findById.mockResolvedValue(null);
    await expect(adminService.grantAdmin(makePrincipal(), "missing")).rejects.toBe(ErrNotFound);
  });

  it("throws ErrAccountDeleted when user is deleted", async () => {
    findById.mockResolvedValue(makeUser("u1", "deleted"));
    await expect(adminService.grantAdmin(makePrincipal(), "u1")).rejects.toBe(ErrAccountDeleted);
  });

  it("returns early without insert/audit when user already has admin role (idempotent)", async () => {
    findById.mockResolvedValue(makeUser("u1"));
    findByUserId.mockResolvedValue(["admin"]);
    await adminService.grantAdmin(makePrincipal(), "u1");
    expect(insert).not.toHaveBeenCalled();
    expect(insertWithinTx).not.toHaveBeenCalled();
  });

  it("inserts role and writes audit on success", async () => {
    findById.mockResolvedValue(makeUser("u1"));
    findByUserId.mockResolvedValue(["candidate"]);
    await adminService.grantAdmin(makePrincipal(), "u1");
    expect(insert).toHaveBeenCalledWith(expect.anything(), "u1", "admin");
    expect(insertWithinTx).toHaveBeenCalledWith(expect.anything(), "admin-1", "user.grant_admin", "user", "u1", expect.objectContaining({ role: "admin" }));
  });
});

describe("adminService.revokeAdmin", () => {
  it("throws ErrCannotModifySelf on self-revocation before any DB access", async () => {
    await expect(adminService.revokeAdmin(makePrincipal("u1"), "u1")).rejects.toBe(ErrCannotModifySelf);
    expect(findById).not.toHaveBeenCalled();
  });

  it("throws ErrNotFound when target user does not exist", async () => {
    findById.mockResolvedValue(null);
    await expect(adminService.revokeAdmin(makePrincipal(), "missing")).rejects.toBe(ErrNotFound);
  });

  it("returns early without delete/audit when user has no admin role (idempotent no-op)", async () => {
    findById.mockResolvedValue(makeUser("u1"));
    findByUserId.mockResolvedValue(["candidate"]);
    await adminService.revokeAdmin(makePrincipal(), "u1");
    expect(deleteRole).not.toHaveBeenCalled();
    expect(insertWithinTx).not.toHaveBeenCalled();
  });

  it("throws ErrLastAdminProtection when countAdmins returns 1", async () => {
    findById.mockResolvedValue(makeUser("u1"));
    findByUserId.mockResolvedValue(["admin"]);
    countAdmins.mockResolvedValue(1);
    await expect(adminService.revokeAdmin(makePrincipal(), "u1")).rejects.toBe(ErrLastAdminProtection);
  });

  it("deletes role and writes audit on success", async () => {
    findById.mockResolvedValue(makeUser("u1"));
    findByUserId.mockResolvedValue(["admin"]);
    countAdmins.mockResolvedValue(2);
    await adminService.revokeAdmin(makePrincipal(), "u1");
    expect(deleteRole).toHaveBeenCalledWith(expect.anything(), "u1", "admin");
    expect(insertWithinTx).toHaveBeenCalledWith(expect.anything(), "admin-1", "user.revoke_admin", "user", "u1", expect.objectContaining({ role: "admin" }));
  });
});

describe("adminService.suspendUser", () => {
  it("throws ErrCannotModifySelf on self-suspension", async () => {
    await expect(adminService.suspendUser(makePrincipal("u1"), "u1")).rejects.toBe(ErrCannotModifySelf);
  });

  it("throws ErrAccountDeleted on deleted user", async () => {
    findById.mockResolvedValue(makeUser("u1", "deleted"));
    await expect(adminService.suspendUser(makePrincipal(), "u1")).rejects.toBe(ErrAccountDeleted);
  });

  it("updates status and writes audit on success", async () => {
    findById.mockResolvedValue(makeUser("u1"));
    await adminService.suspendUser(makePrincipal(), "u1");
    expect(updateStatus).toHaveBeenCalledWith(expect.anything(), "u1", "suspended");
    expect(insertWithinTx).toHaveBeenCalledWith(expect.anything(), "admin-1", "user.suspend", "user", "u1", {});
  });
});

describe("adminService.activateUser", () => {
  it("throws ErrCannotModifySelf on self-activation", async () => {
    await expect(adminService.activateUser(makePrincipal("u1"), "u1")).rejects.toBe(ErrCannotModifySelf);
  });

  it("throws ErrAccountDeleted on deleted user", async () => {
    findById.mockResolvedValue(makeUser("u1", "deleted"));
    await expect(adminService.activateUser(makePrincipal(), "u1")).rejects.toBe(ErrAccountDeleted);
  });

  it("updates status and writes audit on success", async () => {
    findById.mockResolvedValue(makeUser("u1"));
    await adminService.activateUser(makePrincipal(), "u1");
    expect(updateStatus).toHaveBeenCalledWith(expect.anything(), "u1", "active");
    expect(insertWithinTx).toHaveBeenCalledWith(expect.anything(), "admin-1", "user.activate", "user", "u1", {});
  });
});