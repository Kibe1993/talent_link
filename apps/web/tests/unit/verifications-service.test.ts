import { vi, describe, it, expect, beforeEach, afterEach } from "vitest";

const mocks = vi.hoisted(() => ({
  withTransaction: vi.fn(),
  verificationsDecide: vi.fn(),
  employerFindById: vi.fn(),
  employerUpdateStatus: vi.fn(),
  candidateFindById: vi.fn(),
  candidateUpdateStatus: vi.fn(),
  auditInsert: vi.fn(),
  notify: vi.fn(),
  syncVerificationMetadata: vi.fn(),
  usersFindById: vi.fn(),
}));

vi.mock("@/lib/server/db", () => ({
  withTransaction: mocks.withTransaction,
  getPool: vi.fn(),
}));

vi.mock("@/lib/server/repositories/verifications.repository", () => ({
  verificationsRepository: { decide: mocks.verificationsDecide },
}));

vi.mock("@/lib/server/repositories/employer-profiles.repository", () => ({
  employerProfilesRepository: { findById: mocks.employerFindById, updateAccountStatus: mocks.employerUpdateStatus },
}));

vi.mock("@/lib/server/repositories/candidate-profiles.repository", () => ({
  candidateProfilesRepository: { findById: mocks.candidateFindById, updateStatus: mocks.candidateUpdateStatus },
}));

vi.mock("@/lib/server/repositories/audit-log.repository", () => ({
  auditLogRepository: { insertWithinTx: mocks.auditInsert },
}));

vi.mock("@/lib/server/repositories/users.repository", () => ({
  usersRepository: { findById: mocks.usersFindById },
}));

vi.mock("@/lib/server/logger", () => ({
  log: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

vi.mock("@/lib/server/services/notifications.service", () => ({
  notificationsService: { notify: mocks.notify },
}));

vi.mock("@/lib/server/clerk", () => ({
  syncVerificationMetadataBestEffort: mocks.syncVerificationMetadata,
}));

import { verificationsService } from "@/lib/server/services/verifications.service";
import type { Principal } from "@/lib/server/auth/principal";

const principal: Principal = {
  userId: "admin-uuid",
  clerkUserId: "user_admin",
  email: "admin@example.com",
  roles: ["admin"],
};

describe("Bug 4: Clerk metadata sync uses clerk_user_id", () => {
  beforeEach(() => {
    mocks.withTransaction.mockImplementation(async (cb: (tx: unknown) => Promise<unknown>) => cb({}));
    mocks.verificationsDecide.mockResolvedValue({
      id: "v1",
      subject_type: "employer",
      employer_id: "ep1",
      candidate_id: null,
      status: "approved",
    });
    mocks.employerFindById.mockResolvedValue({
      id: "ep1",
      user_id: "supabase-uuid",
      organization: "Acme",
    });
    mocks.employerUpdateStatus.mockResolvedValue({});
    mocks.auditInsert.mockResolvedValue(undefined);
    mocks.notify.mockResolvedValue(undefined);
    mocks.syncVerificationMetadata.mockResolvedValue(undefined);
    mocks.usersFindById.mockResolvedValue({
      id: "supabase-uuid",
      clerk_user_id: "user_2abc123",
      email: "employer@example.com",
      status: "active",
    });
  });

  afterEach(() => vi.clearAllMocks());

  it("passes clerk_user_id (not Supabase UUID) to syncVerificationMetadataBestEffort", async () => {
    await verificationsService.decide(principal, "v1", { decision: "approved" });

    expect(mocks.syncVerificationMetadata).toHaveBeenCalledWith("user_2abc123", "approved");
    expect(mocks.syncVerificationMetadata).not.toHaveBeenCalledWith("supabase-uuid", "approved");
  });

  it("skips sync and logs warning when usersRepository.findById returns null", async () => {
    mocks.usersFindById.mockResolvedValue(null);

    await verificationsService.decide(principal, "v1", { decision: "approved" });

    expect(mocks.syncVerificationMetadata).not.toHaveBeenCalled();
  });

  it("still returns verification result when findById returns null", async () => {
    mocks.usersFindById.mockResolvedValue(null);

    const result = await verificationsService.decide(principal, "v1", { decision: "approved" });
    expect(result.status).toBe("approved");
  });

  it("does NOT call syncVerificationMetadataBestEffort for candidate verification", async () => {
    mocks.verificationsDecide.mockResolvedValue({
      id: "v2",
      subject_type: "candidate",
      employer_id: null,
      candidate_id: "cp1",
      status: "approved",
    });
    mocks.candidateFindById.mockResolvedValue({ user_id: "candidate-uuid", name: "Jane" });

    await verificationsService.decide(principal, "v2", { decision: "approved" });

    expect(mocks.syncVerificationMetadata).not.toHaveBeenCalled();
  });
});