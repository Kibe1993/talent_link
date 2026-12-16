import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Principal } from "@/lib/server/auth/principal";

const {
  mockWithTransaction,
  mockUpdateStatus,
  mockFindById,
  mockInsertAudit,
  mockCandidateSoftDelete,
  mockEmployerSoftDelete,
  mockCandidateListForAdmin,
  mockCandidateCountForAdmin,
  mockEmployerListForAdmin,
  mockEmployerCountForAdmin,
  mockDeleteAllForUser,
  mockCandidateFindByUserId,
  mockCandidateListDocuments,
  mockCandidateListVideos,
  mockCandidateUpdateStatus,
  mockEmployerFindByUserId,
  mockVerificationsListForCandidate,
  mockVerificationsDecide,
  mockVerificationsBatchApprove,
  mockVerificationsDeleteByCandidate,
  mockVerificationsDeleteByEmployer,
} = vi.hoisted(() => ({
  mockWithTransaction: vi.fn(),
  mockUpdateStatus: vi.fn(),
  mockFindById: vi.fn(),
  mockInsertAudit: vi.fn(),
  mockCandidateSoftDelete: vi.fn(),
  mockEmployerSoftDelete: vi.fn(),
  mockCandidateListForAdmin: vi.fn(),
  mockCandidateCountForAdmin: vi.fn(),
  mockEmployerListForAdmin: vi.fn(),
  mockEmployerCountForAdmin: vi.fn(),
  mockDeleteAllForUser: vi.fn(),
  mockCandidateFindByUserId: vi.fn(),
  mockCandidateListDocuments: vi.fn(),
  mockCandidateListVideos: vi.fn(),
  mockCandidateUpdateStatus: vi.fn(),
  mockEmployerFindByUserId: vi.fn(),
  mockVerificationsListForCandidate: vi.fn(),
  mockVerificationsDecide: vi.fn(),
  mockVerificationsBatchApprove: vi.fn(),
  mockVerificationsDeleteByCandidate: vi.fn(),
  mockVerificationsDeleteByEmployer: vi.fn(),
}));

const mockTx = { query: vi.fn() } as unknown as object;

vi.mock("@/lib/server/db", () => ({
  withTransaction: mockWithTransaction,
}));

vi.mock("@/lib/server/repositories/users.repository", () => ({
  usersRepository: {
    updateStatus: mockUpdateStatus,
    findById: mockFindById,
  },
}));

vi.mock("@/lib/server/repositories/audit-log.repository", () => ({
  auditLogRepository: {
    insertWithinTx: mockInsertAudit,
  },
}));

vi.mock("@/lib/server/repositories/candidate-profiles.repository", () => ({
  candidateProfilesRepository: {
    softDeleteByUserId: mockCandidateSoftDelete,
    listForAdmin: mockCandidateListForAdmin,
    countForAdmin: mockCandidateCountForAdmin,
    findByUserId: mockCandidateFindByUserId,
    listDocuments: mockCandidateListDocuments,
    listVideos: mockCandidateListVideos,
    updateStatus: mockCandidateUpdateStatus,
  },
}));

vi.mock("@/lib/server/repositories/employer-profiles.repository", () => ({
  employerProfilesRepository: {
    softDeleteByUserId: mockEmployerSoftDelete,
    listForAdmin: mockEmployerListForAdmin,
    countForAdmin: mockEmployerCountForAdmin,
    findByUserId: mockEmployerFindByUserId,
  },
}));

vi.mock("@/lib/server/repositories/user-roles.repository", () => ({
  userRolesRepository: { deleteAllForUser: mockDeleteAllForUser },
}));

vi.mock("@/lib/server/repositories/verifications.repository", () => ({
  verificationsRepository: {
    listForCandidate: mockVerificationsListForCandidate,
    decide: mockVerificationsDecide,
    batchApproveForCandidate: mockVerificationsBatchApprove,
    deleteByCandidateProfileId: mockVerificationsDeleteByCandidate,
    deleteByEmployerProfileId: mockVerificationsDeleteByEmployer,
  },
}));

vi.mock("@/lib/server/repositories/payments.repository", () => ({
  paymentsRepository: {},
}));

vi.mock("@/lib/server/repositories/entitlements.repository", () => ({
  entitlementsRepository: {},
}));

vi.mock("@/lib/server/repositories/events.repository", () => ({
  eventsRepository: {},
}));

vi.mock("@/lib/server/logger", () => ({
  log: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

function principal(): Principal {
  return { userId: "admin-1", clerkUserId: "clerk-admin", email: "admin@example.com", roles: ["admin"] };
}

beforeEach(() => {
  vi.clearAllMocks();
  mockWithTransaction.mockImplementation(async (cb: (tx: unknown) => Promise<unknown>) => cb(mockTx));
  mockUpdateStatus.mockResolvedValue(undefined);
  mockInsertAudit.mockResolvedValue(undefined);
  mockCandidateSoftDelete.mockResolvedValue(undefined);
  mockEmployerSoftDelete.mockResolvedValue(undefined);
  mockCandidateListForAdmin.mockResolvedValue([]);
  mockCandidateCountForAdmin.mockResolvedValue(0);
  mockEmployerListForAdmin.mockResolvedValue([]);
  mockEmployerCountForAdmin.mockResolvedValue(0);
  mockDeleteAllForUser.mockResolvedValue(undefined);
  mockCandidateFindByUserId.mockResolvedValue(null);
  mockCandidateListDocuments.mockResolvedValue([]);
  mockCandidateListVideos.mockResolvedValue([]);
  mockCandidateUpdateStatus.mockResolvedValue({});
  mockEmployerFindByUserId.mockResolvedValue(null);
  mockVerificationsListForCandidate.mockResolvedValue([]);
  mockVerificationsBatchApprove.mockResolvedValue(0);
  mockVerificationsDecide.mockResolvedValue({});
  mockVerificationsDeleteByCandidate.mockResolvedValue(undefined);
  mockVerificationsDeleteByEmployer.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.resetModules();
});

describe("deleteCandidate", () => {
  it("soft-deletes candidate profile within the transaction", async () => {
    mockFindById.mockResolvedValue({ id: "user-1", status: "active" });
    const { adminService } = await import("@/lib/server/services/admin.service");
    await adminService.deleteCandidate(principal(), "user-1");
    expect(mockUpdateStatus).toHaveBeenCalledWith(mockTx, "user-1", "deleted");
    expect(mockCandidateSoftDelete).toHaveBeenCalledWith(mockTx, "user-1");
    expect(mockDeleteAllForUser).toHaveBeenCalledWith(mockTx, "user-1");
    expect(mockInsertAudit).toHaveBeenCalledWith(mockTx, "admin-1", "candidate.delete", "candidate", "user-1", {});
  });

  it("throws ErrCannotModifySelf when target is self", async () => {
    const { adminService } = await import("@/lib/server/services/admin.service");
    await expect(adminService.deleteCandidate(principal(), "admin-1")).rejects.toMatchObject({ code: "cannot_modify_self" });
    expect(mockUpdateStatus).not.toHaveBeenCalled();
  });
});

describe("deleteEmployer", () => {
  it("soft-deletes employer profile within the transaction", async () => {
    mockFindById.mockResolvedValue({ id: "user-2", status: "active" });
    const { adminService } = await import("@/lib/server/services/admin.service");
    await adminService.deleteEmployer(principal(), "user-2");
    expect(mockUpdateStatus).toHaveBeenCalledWith(mockTx, "user-2", "deleted");
    expect(mockEmployerSoftDelete).toHaveBeenCalledWith(mockTx, "user-2");
    expect(mockDeleteAllForUser).toHaveBeenCalledWith(mockTx, "user-2");
    expect(mockInsertAudit).toHaveBeenCalledWith(mockTx, "admin-1", "employer.delete", "employer", "user-2", {});
  });

  it("throws ErrCannotModifySelf when target is self", async () => {
    const { adminService } = await import("@/lib/server/services/admin.service");
    await expect(adminService.deleteEmployer(principal(), "admin-1")).rejects.toMatchObject({ code: "cannot_modify_self" });
    expect(mockUpdateStatus).not.toHaveBeenCalled();
  });
});

describe("resurrection guards", () => {
  it("verifyCandidate throws ErrAccountDeleted for deleted user", async () => {
    mockFindById.mockResolvedValue({ id: "user-1", status: "deleted" });
    const { adminService } = await import("@/lib/server/services/admin.service");
    await expect(adminService.verifyCandidate(principal(), "user-1")).rejects.toMatchObject({ code: "account_deleted" });
    expect(mockUpdateStatus).not.toHaveBeenCalled();
  });

  it("verifyCandidate throws ErrNotFound for missing user", async () => {
    mockFindById.mockResolvedValue(null);
    const { adminService } = await import("@/lib/server/services/admin.service");
    await expect(adminService.verifyCandidate(principal(), "user-1")).rejects.toMatchObject({ code: "not_found" });
    expect(mockUpdateStatus).not.toHaveBeenCalled();
  });

  it("verifyCandidate proceeds for active user", async () => {
    mockFindById.mockResolvedValue({ id: "user-1", status: "active" });
    const { adminService } = await import("@/lib/server/services/admin.service");
    await adminService.verifyCandidate(principal(), "user-1");
    expect(mockUpdateStatus).toHaveBeenCalledWith(mockTx, "user-1", "active");
  });

  it("activateCandidate throws ErrAccountDeleted for deleted user", async () => {
    mockFindById.mockResolvedValue({ id: "user-1", status: "deleted" });
    const { adminService } = await import("@/lib/server/services/admin.service");
    await expect(adminService.activateCandidate(principal(), "user-1")).rejects.toMatchObject({ code: "account_deleted" });
    expect(mockUpdateStatus).not.toHaveBeenCalled();
  });

  it("activateEmployer throws ErrAccountDeleted for deleted user", async () => {
    mockFindById.mockResolvedValue({ id: "user-2", status: "deleted" });
    const { adminService } = await import("@/lib/server/services/admin.service");
    await expect(adminService.activateEmployer(principal(), "user-2")).rejects.toMatchObject({ code: "account_deleted" });
    expect(mockUpdateStatus).not.toHaveBeenCalled();
  });
});

describe("listCandidates filter propagation", () => {
  it("passes search, verificationStatus, and status to listForAdmin", async () => {
    const { adminService } = await import("@/lib/server/services/admin.service");
    await adminService.listCandidates("Jane", "pending", "active", 20, 0);
    expect(mockCandidateListForAdmin).toHaveBeenCalledWith("Jane", "pending", "active", 20, 0);
    expect(mockCandidateCountForAdmin).toHaveBeenCalledWith("Jane", "pending", "active");
  });
});

describe("listEmployers filter propagation", () => {
  it("passes search and status to listForAdmin", async () => {
    const { adminService } = await import("@/lib/server/services/admin.service");
    await adminService.listEmployers("Acme", "active", 20, 0);
    expect(mockEmployerListForAdmin).toHaveBeenCalledWith("Acme", "active", 20, 0);
    expect(mockEmployerCountForAdmin).toHaveBeenCalledWith("Acme", "active");
  });
});
describe("verifyCandidate verification status update", () => {
  it("updates candidate profile verification_status to verified when profile exists", async () => {
    mockFindById.mockResolvedValue({ id: "user-1", status: "active" });
    mockCandidateFindByUserId.mockResolvedValue({ id: "profile-1", user_id: "user-1" });
    mockVerificationsListForCandidate.mockResolvedValue([]);
    const { adminService } = await import("@/lib/server/services/admin.service");
    await adminService.verifyCandidate(principal(), "user-1");
    expect(mockCandidateUpdateStatus).toHaveBeenCalledWith(mockTx, "profile-1", "verified", "verified");
  });

  it("approves pending verification records when verifying a candidate", async () => {
    mockFindById.mockResolvedValue({ id: "user-1", status: "active" });
    mockCandidateFindByUserId.mockResolvedValue({ id: "profile-1", user_id: "user-1" });
    mockVerificationsBatchApprove.mockResolvedValue(1);
    const { adminService } = await import("@/lib/server/services/admin.service");
    await adminService.verifyCandidate(principal(), "user-1");
    expect(mockVerificationsBatchApprove).toHaveBeenCalledWith(mockTx, {
      candidateId: "profile-1",
      reviewerId: "admin-1",
      reviewNotes: "Approved via candidate list verify action",
      premiumCategoryAwarded: "bronze",
    });
  });
});

describe("deleteCandidate dependent record cleanup", () => {
  it("deletes verification records for the candidate profile", async () => {
    mockFindById.mockResolvedValue({ id: "user-1", status: "active", clerk_user_id: "clerk-1" });
    mockCandidateFindByUserId.mockResolvedValue({ id: "profile-1", user_id: "user-1" });
    const { adminService } = await import("@/lib/server/services/admin.service");
    await adminService.deleteCandidate(principal(), "user-1");
    expect(mockVerificationsDeleteByCandidate).toHaveBeenCalledWith(mockTx, "profile-1");
  });
});

describe("deleteEmployer dependent record cleanup", () => {
  it("deletes verification records for the employer profile", async () => {
    mockFindById.mockResolvedValue({ id: "user-2", status: "active", clerk_user_id: "clerk-2" });
    mockEmployerFindByUserId.mockResolvedValue({ id: "emp-profile-1", user_id: "user-2" });
    const { adminService } = await import("@/lib/server/services/admin.service");
    await adminService.deleteEmployer(principal(), "user-2");
    expect(mockVerificationsDeleteByEmployer).toHaveBeenCalledWith(mockTx, "emp-profile-1");
  });
});