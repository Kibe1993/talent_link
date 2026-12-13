import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Principal } from "@/lib/server/auth/principal";

const { mockWithTransaction, mockUpsertFromWebhook, mockFindByUserId, mockInsertRole, mockInsertAudit, mockProvisionAdminMetadata, mockUpdateStatus } = vi.hoisted(() => ({
  mockWithTransaction: vi.fn(),
  mockUpsertFromWebhook: vi.fn(),
  mockFindByUserId: vi.fn(),
  mockInsertRole: vi.fn(),
  mockInsertAudit: vi.fn(),
  mockProvisionAdminMetadata: vi.fn(),
  mockUpdateStatus: vi.fn(),
}));

const mockTx = { query: vi.fn() } as unknown as object;

vi.mock("@/lib/server/db", () => ({
  withTransaction: mockWithTransaction,
}));

vi.mock("@/lib/server/repositories/users.repository", () => ({
  usersRepository: {
    upsertFromWebhook: mockUpsertFromWebhook,
    updateStatus: mockUpdateStatus,
  },
}));

vi.mock("@/lib/server/repositories/user-roles.repository", () => ({
  userRolesRepository: {
    findByUserId: mockFindByUserId,
    insert: mockInsertRole,
  },
}));

vi.mock("@/lib/server/repositories/audit-log.repository", () => ({
  auditLogRepository: {
    insertWithinTx: mockInsertAudit,
  },
}));

vi.mock("@/lib/server/clerk", () => ({
  provisionAdminMetadata: mockProvisionAdminMetadata,
}));

vi.mock("@/lib/server/logger", () => ({
  log: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

function principal(clerkUserId = "clerk-admin"): Principal {
  return { userId: "admin-1", clerkUserId, email: "admin@example.com", roles: ["admin"] };
}

beforeEach(() => {
  mockWithTransaction.mockReset();
  mockUpsertFromWebhook.mockReset();
  mockFindByUserId.mockReset();
  mockInsertRole.mockReset();
  mockInsertAudit.mockReset();
  mockProvisionAdminMetadata.mockReset();
  mockUpdateStatus.mockReset();
  mockWithTransaction.mockImplementation(async (cb: (tx: unknown) => Promise<unknown>) => cb(mockTx));
  mockProvisionAdminMetadata.mockResolvedValue(undefined);
  delete process.env.PROVISIONING_ADMIN_ALLOWLIST;
});

afterEach(() => {
  vi.resetModules();
  delete process.env.PROVISIONING_ADMIN_ALLOWLIST;
});

describe("provisioningService.provisionAdmin", () => {
  it("inserts audit_log within the transaction when provisioning a new admin", async () => {
    mockUpsertFromWebhook.mockResolvedValue({ id: "user-new", clerk_id: "clerk-new", email: "new@example.com", status: "active" });
    mockFindByUserId.mockResolvedValue([]);

    const { provisioningService } = await import("@/lib/server/services/provisioning.service");
    await provisioningService.provisionAdmin(principal(), { clerkUserId: "clerk-new", email: "new@example.com" });

    expect(mockInsertAudit).toHaveBeenCalledWith(mockTx, "admin-1", "provision_admin", "user", "user-new", { email: "new@example.com" });
    expect(mockInsertRole).toHaveBeenCalledWith(mockTx, "user-new", "admin");
  });

  it("throws ErrAlreadyAdmin when user already has admin role", async () => {
    mockUpsertFromWebhook.mockResolvedValue({ id: "user-existing", clerk_id: "clerk-existing", email: "existing@example.com", status: "active" });
    mockFindByUserId.mockResolvedValue(["admin"]);

    const { provisioningService } = await import("@/lib/server/services/provisioning.service");
    await expect(
      provisioningService.provisionAdmin(principal(), { clerkUserId: "clerk-existing" }),
    ).rejects.toMatchObject({ code: "already_admin" });
    expect(mockInsertRole).not.toHaveBeenCalled();
    expect(mockInsertAudit).not.toHaveBeenCalled();
  });

  it("throws ErrProvisioningNotAllowed when principal not in allowlist", async () => {
    process.env.PROVISIONING_ADMIN_ALLOWLIST = "clerk-allowed,clerk-other";
    mockUpsertFromWebhook.mockResolvedValue({ id: "user-x", clerk_id: "clerk-x", email: null, status: "active" });

    const { provisioningService } = await import("@/lib/server/services/provisioning.service");
    await expect(
      provisioningService.provisionAdmin(principal("clerk-not-allowed"), { clerkUserId: "clerk-target" }),
    ).rejects.toMatchObject({ code: "provisioning_not_allowed" });
    expect(mockUpsertFromWebhook).not.toHaveBeenCalled();
  });

  it("allows provisioning when principal is in allowlist", async () => {
    process.env.PROVISIONING_ADMIN_ALLOWLIST = "clerk-allowed";
    mockUpsertFromWebhook.mockResolvedValue({ id: "user-new", clerk_id: "clerk-new", email: null, status: "active" });
    mockFindByUserId.mockResolvedValue([]);

    const { provisioningService } = await import("@/lib/server/services/provisioning.service");
    await provisioningService.provisionAdmin(principal("clerk-allowed"), { clerkUserId: "clerk-new" });
    expect(mockInsertRole).toHaveBeenCalledWith(mockTx, "user-new", "admin");
  });

  it("throws ErrValidation for empty clerkUserId", async () => {
    const { provisioningService } = await import("@/lib/server/services/provisioning.service");
    await expect(
      provisioningService.provisionAdmin(principal(), { clerkUserId: "  " }),
    ).rejects.toMatchObject({ code: "invalid_request" });
    expect(mockUpsertFromWebhook).not.toHaveBeenCalled();
  });

  it("checks authorization before any database write", async () => {
    process.env.PROVISIONING_ADMIN_ALLOWLIST = "clerk-allowed";
    const { provisioningService } = await import("@/lib/server/services/provisioning.service");
    await expect(
      provisioningService.provisionAdmin(principal("clerk-not-allowed"), { clerkUserId: "clerk-target" }),
    ).rejects.toMatchObject({ code: "provisioning_not_allowed" });
    expect(mockWithTransaction).not.toHaveBeenCalled();
  });
});

describe("adminService self-guards", () => {
  it("suspendCandidate throws ErrCannotModifySelf when target is self", async () => {
    const { adminService } = await import("@/lib/server/services/admin.service");
    await expect(
      adminService.suspendCandidate(principal(), "admin-1"),
    ).rejects.toMatchObject({ code: "cannot_modify_self" });
    expect(mockUpdateStatus).not.toHaveBeenCalled();
  });

  it("activateCandidate throws ErrCannotModifySelf when target is self", async () => {
    const { adminService } = await import("@/lib/server/services/admin.service");
    await expect(
      adminService.activateCandidate(principal(), "admin-1"),
    ).rejects.toMatchObject({ code: "cannot_modify_self" });
    expect(mockUpdateStatus).not.toHaveBeenCalled();
  });

  it("deleteCandidate throws ErrCannotModifySelf when target is self", async () => {
    const { adminService } = await import("@/lib/server/services/admin.service");
    await expect(
      adminService.deleteCandidate(principal(), "admin-1"),
    ).rejects.toMatchObject({ code: "cannot_modify_self" });
    expect(mockUpdateStatus).not.toHaveBeenCalled();
  });

  it("activateEmployer throws ErrCannotModifySelf when target is self", async () => {
    const { adminService } = await import("@/lib/server/services/admin.service");
    await expect(
      adminService.activateEmployer(principal(), "admin-1"),
    ).rejects.toMatchObject({ code: "cannot_modify_self" });
    expect(mockUpdateStatus).not.toHaveBeenCalled();
  });

  it("suspendCandidate proceeds when target is different", async () => {
    mockUpdateStatus.mockResolvedValue(undefined);
    mockInsertAudit.mockResolvedValue(undefined);
    const { adminService } = await import("@/lib/server/services/admin.service");
    await adminService.suspendCandidate(principal(), "user-other");
    expect(mockUpdateStatus).toHaveBeenCalledWith(mockTx, "user-other", "suspended");
  });
});