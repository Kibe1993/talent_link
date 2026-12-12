import { withTransaction } from "../db";
import type { Principal } from "../auth/principal";
import { usersRepository } from "../repositories/users.repository";
import { userRolesRepository } from "../repositories/user-roles.repository";
import { candidateProfilesRepository } from "../repositories/candidate-profiles.repository";
import { employerProfilesRepository } from "../repositories/employer-profiles.repository";
import { verificationsRepository } from "../repositories/verifications.repository";
import { paymentsRepository, type RevenueSummaryRow } from "../repositories/payments.repository";
import { entitlementsRepository } from "../repositories/entitlements.repository";
import { auditLogRepository } from "../repositories/audit-log.repository";
import { eventsRepository } from "../repositories/events.repository";
import { ErrCannotSuspendSelf, ErrCannotModifySelf, ErrNotFound, ErrAccountDeleted } from "../errors";

export interface AdminStats {
  candidates: number;
  employers: number;
  pendingVerifications: number;
  activeEntitlements: number;
  revenue: RevenueSummaryRow;
}

async function assertNotDeleted(userId: string): Promise<void> {
  const user = await usersRepository.findById(userId);
  if (!user) throw ErrNotFound;
  if (user.status === "deleted") throw ErrAccountDeleted;
}

export const adminService = {
  async getStats(): Promise<AdminStats> {
    const [candidates, employers, pendingVerifications, activeEntitlements, revenue] = await Promise.all([
      candidateProfilesRepository.countForAdmin("", "", ""),
      employerProfilesRepository.countForAdmin("", ""),
      verificationsRepository.countPending(),
      entitlementsRepository.countActive(),
      paymentsRepository.getRevenueSummary(),
    ]);

    return { candidates, employers, pendingVerifications, activeEntitlements, revenue };
  },

  async listActivity(limit: number) {
    return eventsRepository.listRecentActivity(limit);
  },

  async listCandidates(search: string, verificationStatus: string, status: string, limit: number, offset: number) {
    const [items, total] = await Promise.all([
      candidateProfilesRepository.listForAdmin(search, verificationStatus, status, limit, offset),
      candidateProfilesRepository.countForAdmin(search, verificationStatus, status),
    ]);
    return { items, total };
  },

  async getCandidate(id: string) {
    const detail = await candidateProfilesRepository.getDetailForAdmin(id);
    if (!detail) {
      throw ErrNotFound;
    }
    return detail;
  },

  async verifyCandidate(principal: Principal, id: string): Promise<void> {
    await assertNotDeleted(id);
    await withTransaction(async (tx) => {
      await usersRepository.updateStatus(tx, id, "active");
      await auditLogRepository.insertWithinTx(tx, principal.userId, "candidate.verify", "candidate", id, {});
    });
  },

  async suspendCandidate(principal: Principal, id: string): Promise<void> {
    if (principal.userId === id) throw ErrCannotModifySelf;
    await withTransaction(async (tx) => {
      await usersRepository.updateStatus(tx, id, "suspended");
      await auditLogRepository.insertWithinTx(tx, principal.userId, "candidate.suspend", "candidate", id, {});
    });
  },

  async activateCandidate(principal: Principal, id: string): Promise<void> {
    if (principal.userId === id) throw ErrCannotModifySelf;
    await assertNotDeleted(id);
    await withTransaction(async (tx) => {
      await usersRepository.updateStatus(tx, id, "active");
      await auditLogRepository.insertWithinTx(tx, principal.userId, "candidate.activate", "candidate", id, {});
    });
  },

  async deleteCandidate(principal: Principal, id: string): Promise<void> {
    if (principal.userId === id) throw ErrCannotModifySelf;
    await withTransaction(async (tx) => {
      await usersRepository.updateStatus(tx, id, "deleted");
      await candidateProfilesRepository.softDeleteByUserId(tx, id);
      await userRolesRepository.deleteAllForUser(tx, id);
      await auditLogRepository.insertWithinTx(tx, principal.userId, "candidate.delete", "candidate", id, {});
    });
  },

  async listEmployers(search: string, status: string, limit: number, offset: number) {
    const [items, total] = await Promise.all([
      employerProfilesRepository.listForAdmin(search, status, limit, offset),
      employerProfilesRepository.countForAdmin(search, status),
    ]);
    return { items, total };
  },

  async getEmployer(id: string) {
    const detail = await employerProfilesRepository.getDetailForAdmin(id);
    if (!detail) {
      throw ErrNotFound;
    }
    return detail;
  },

  async suspendEmployer(principal: Principal, id: string): Promise<void> {
    if (principal.userId === id) {
      throw ErrCannotSuspendSelf;
    }

    await withTransaction(async (tx) => {
      await usersRepository.updateStatus(tx, id, "suspended");
      await auditLogRepository.insertWithinTx(tx, principal.userId, "employer.suspend", "employer", id, {});
    });
  },

  async activateEmployer(principal: Principal, id: string): Promise<void> {
    if (principal.userId === id) throw ErrCannotModifySelf;
    await assertNotDeleted(id);
    await withTransaction(async (tx) => {
      await usersRepository.updateStatus(tx, id, "active");
      await auditLogRepository.insertWithinTx(tx, principal.userId, "employer.activate", "employer", id, {});
    });
  },

  async deleteEmployer(principal: Principal, id: string): Promise<void> {
    if (principal.userId === id) throw ErrCannotModifySelf;
    await withTransaction(async (tx) => {
      await usersRepository.updateStatus(tx, id, "deleted");
      await employerProfilesRepository.softDeleteByUserId(tx, id);
      await userRolesRepository.deleteAllForUser(tx, id);
      await auditLogRepository.insertWithinTx(tx, principal.userId, "employer.delete", "employer", id, {});
    });
  },

  async listVerificationQueue(limit: number, offset: number) {
    const [items, total] = await Promise.all([
      verificationsRepository.listForQueue(limit, offset),
      verificationsRepository.countPending(),
    ]);
    return { items, total };
  },

  async listAuditLog(actionType: string, limit: number, offset: number) {
    const [items, total] = await Promise.all([
      auditLogRepository.list(actionType, limit, offset),
      auditLogRepository.countFiltered(actionType),
    ]);
    return { items, total };
  },
};