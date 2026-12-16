import { withTransaction } from "../db";
import type { Principal } from "../auth/principal";
import { usersRepository, type UserListRow } from "../repositories/users.repository";
import { userRolesRepository } from "../repositories/user-roles.repository";
import { candidateProfilesRepository } from "../repositories/candidate-profiles.repository";
import { employerProfilesRepository } from "../repositories/employer-profiles.repository";
import { verificationsRepository, type VerificationSubjectType } from "../repositories/verifications.repository";
import { paymentsRepository, type RevenueSummaryRow } from "../repositories/payments.repository";
import { entitlementsRepository } from "../repositories/entitlements.repository";
import { auditLogRepository, type AuditLogWithAdminRow } from "../repositories/audit-log.repository";
import { eventsRepository } from "../repositories/events.repository";
import { ErrCannotSuspendSelf, ErrCannotModifySelf, ErrNotFound, ErrAccountDeleted, ErrLastAdminProtection } from "../errors";
import { log } from "../logger";
import { bucketForDocumentKind, type BucketName } from "../storage";

export interface AdminStats {
  candidates: number;
  employers: number;
  pendingVerifications: number;
  pendingCandidateVerifications: number;
  pendingEmployerVerifications: number;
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
    const [candidates, employers, pendingCandidateVerifications, pendingEmployerVerifications, activeEntitlements, revenue] = await Promise.all([
      candidateProfilesRepository.countForAdmin("", "", ""),
      employerProfilesRepository.countForAdmin("", ""),
      verificationsRepository.countPendingForCandidates(),
      verificationsRepository.countPendingForEmployers(),
      entitlementsRepository.countActive(),
      paymentsRepository.getRevenueSummary(),
    ]);

    return {
      candidates,
      employers,
      pendingVerifications: pendingCandidateVerifications + pendingEmployerVerifications,
      pendingCandidateVerifications,
      pendingEmployerVerifications,
      activeEntitlements,
      revenue,
    };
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
      const profile = await candidateProfilesRepository.findByUserId(id);
      if (profile) {
        await candidateProfilesRepository.updateStatus(tx, profile.id, "verified", "verified");
        await verificationsRepository.batchApproveForCandidate(tx, {
          candidateId: profile.id,
          reviewerId: principal.userId,
          reviewNotes: "Approved via candidate list verify action",
          premiumCategoryAwarded: "bronze",
        });
      }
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

    const cloudinaryAssets: { publicId: string; resourceType: "image" | "video" }[] = [];
    const supabaseObjects: { bucket: BucketName; key: string }[] = [];
    let clerkUserId: string | null = null;
    let profileId: string | null = null;

    try {
      const profile = await candidateProfilesRepository.findByUserId(id);
      if (profile) {
        profileId = profile.id;
        const [documents, videos] = await Promise.all([
          candidateProfilesRepository.listDocuments(profile.id),
          candidateProfilesRepository.listVideos(profile.id),
        ]);
        for (const doc of documents) {
          if (doc.cloudinary_public_id) {
            cloudinaryAssets.push({ publicId: doc.cloudinary_public_id, resourceType: "image" });
          }
          if (doc.storage_key) {
            const bucket = bucketForDocumentKind(doc.kind);
            if (bucket) {
              supabaseObjects.push({ bucket, key: doc.storage_key });
            }
          }
        }
        for (const video of videos) {
          if (video.cloudinary_public_id) {
            cloudinaryAssets.push({ publicId: video.cloudinary_public_id, resourceType: "video" });
          }
          if (video.storage_key) {
            supabaseObjects.push({ bucket: "videos", key: video.storage_key });
          }
        }
      }
      const user = await usersRepository.findById(id);
      if (user) clerkUserId = user.clerk_user_id;
    } catch (err) {
      log.warn("admin.delete_candidate.gather_failed", { id, err: String(err) });
    }

    await withTransaction(async (tx) => {
      if (profileId) {
        await verificationsRepository.deleteByCandidateProfileId(tx, profileId);
        await tx.query(`DELETE FROM candidate_documents WHERE candidate_profile_id = $1`, [profileId]);
        await tx.query(`DELETE FROM candidate_videos WHERE candidate_profile_id = $1`, [profileId]);
        await tx.query(`DELETE FROM applications WHERE candidate_id = $1`, [profileId]);
        await tx.query(`DELETE FROM messages WHERE candidate_id = $1`, [profileId]);
        await tx.query(`DELETE FROM saved_candidates WHERE candidate_id = $1`, [profileId]);
        await tx.query(`DELETE FROM unlocked_contacts WHERE candidate_id = $1`, [profileId]);
        await tx.query(`DELETE FROM profile_views WHERE candidate_id = $1`, [profileId]);
      }
      await tx.query(`DELETE FROM candidate_drafts WHERE user_id = $1`, [id]);
      await candidateProfilesRepository.softDeleteByUserId(tx, id);
      await userRolesRepository.deleteAllForUser(tx, id);
      await usersRepository.updateStatus(tx, id, "deleted");
      await auditLogRepository.insertWithinTx(tx, principal.userId, "candidate.delete", "candidate", id, {});
    });

    if (cloudinaryAssets.length > 0) {
      try {
        const { deleteCloudinaryAsset } = await import("../cloudinary/cloudinary-upload");
        await Promise.all(
          cloudinaryAssets.map((asset) => deleteCloudinaryAsset(asset.publicId, asset.resourceType)),
        );
      } catch (err) {
        log.warn("admin.delete_candidate.cloudinary_failed", { id, count: cloudinaryAssets.length, err: String(err) });
      }
    }

    if (supabaseObjects.length > 0) {
      try {
        const { deleteFile } = await import("../storage");
        await Promise.all(
          supabaseObjects.map((obj) => deleteFile(obj.bucket, obj.key)),
        );
      } catch (err) {
        log.warn("admin.delete_candidate.storage_failed", { id, count: supabaseObjects.length, err: String(err) });
      }
    }

    if (clerkUserId) {
      try {
        const { getClerkBackend } = await import("../clerk");
        const client = getClerkBackend();
        await client.users.deleteUser(clerkUserId);
      } catch (err) {
        log.warn("admin.delete_candidate.clerk_failed", { id, clerkUserId, err: String(err) });
      }
    }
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

    const cloudinaryAssets: { publicId: string; resourceType: "image" | "video" }[] = [];
    const supabaseObjects: { bucket: BucketName; key: string }[] = [];
    let clerkUserId: string | null = null;
    let profileId: string | null = null;

    try {
      const profile = await employerProfilesRepository.findByUserId(id);
      if (profile) {
        profileId = profile.id;
        if (profile.logo_cloudinary_public_id) {
          cloudinaryAssets.push({ publicId: profile.logo_cloudinary_public_id, resourceType: "image" });
        }
        if (profile.logo_storage_key) {
          supabaseObjects.push({ bucket: "candidate-photos", key: profile.logo_storage_key });
        }
      }
      const user = await usersRepository.findById(id);
      if (user) clerkUserId = user.clerk_user_id;
    } catch (err) {
      log.warn("admin.delete_employer.gather_failed", { id, err: String(err) });
    }

    await withTransaction(async (tx) => {
      if (profileId) {
        await verificationsRepository.deleteByEmployerProfileId(tx, profileId);
        await tx.query(`DELETE FROM jobs WHERE employer_id = $1`, [profileId]);
        await tx.query(`DELETE FROM applications WHERE employer_id = $1`, [profileId]);
        await tx.query(`DELETE FROM messages WHERE employer_id = $1`, [profileId]);
        await tx.query(`DELETE FROM saved_candidates WHERE employer_id = $1`, [profileId]);
        await tx.query(`DELETE FROM unlocked_contacts WHERE employer_id = $1`, [profileId]);
        await tx.query(`DELETE FROM search_events WHERE employer_id = $1`, [profileId]);
        await tx.query(`DELETE FROM entitlements WHERE employer_id = $1`, [profileId]);
      }
      await employerProfilesRepository.softDeleteByUserId(tx, id);
      await userRolesRepository.deleteAllForUser(tx, id);
      await usersRepository.updateStatus(tx, id, "deleted");
      await auditLogRepository.insertWithinTx(tx, principal.userId, "employer.delete", "employer", id, {});
    });

    if (cloudinaryAssets.length > 0) {
      try {
        const { deleteCloudinaryAsset } = await import("../cloudinary/cloudinary-upload");
        await Promise.all(
          cloudinaryAssets.map((asset) => deleteCloudinaryAsset(asset.publicId, asset.resourceType)),
        );
      } catch (err) {
        log.warn("admin.delete_employer.cloudinary_failed", { id, count: cloudinaryAssets.length, err: String(err) });
      }
    }

    if (supabaseObjects.length > 0) {
      try {
        const { deleteFile } = await import("../storage");
        await Promise.all(
          supabaseObjects.map((obj) => deleteFile(obj.bucket, obj.key)),
        );
      } catch (err) {
        log.warn("admin.delete_employer.storage_failed", { id, count: supabaseObjects.length, err: String(err) });
      }
    }

    if (clerkUserId) {
      try {
        const { getClerkBackend } = await import("../clerk");
        const client = getClerkBackend();
        await client.users.deleteUser(clerkUserId);
      } catch (err) {
        log.warn("admin.delete_employer.clerk_failed", { id, clerkUserId, err: String(err) });
      }
    }
  },

  async listVerificationQueue(limit: number, offset: number, subjectType?: VerificationSubjectType) {
    if (subjectType) {
      const [items, total] = await Promise.all([
        verificationsRepository.listForQueueBySubjectType(subjectType, limit, offset),
        verificationsRepository.countPendingForSubjectType(subjectType),
      ]);
      return { items, total };
    }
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

  async listUsers(search: string, role: string, status: string, limit: number, offset: number): Promise<{ items: UserListRow[]; total: number; adminCount: number }> {
    const [items, total, adminCount] = await Promise.all([
      usersRepository.listForAdmin(search, role, status, limit, offset),
      usersRepository.countForAdmin(search, role, status),
      usersRepository.countAdmins(),
    ]);
    return { items, total, adminCount };
  },

  async getUserDetail(id: string): Promise<{ user: import("../repositories/users.repository").UserRow; roles: string[]; auditLog: AuditLogWithAdminRow[] }> {
    const user = await usersRepository.findById(id);
    if (!user) throw ErrNotFound;
    const [roles, auditLog] = await Promise.all([
      userRolesRepository.findByUserId(id),
      auditLogRepository.listByEntity("user", id, 20),
    ]);
    return { user, roles, auditLog };
  },

  async grantAdmin(principal: Principal, id: string): Promise<void> {
    await assertNotDeleted(id);
    const existingRoles = await userRolesRepository.findByUserId(id);
    if (existingRoles.includes("admin")) {
      log.info("admin.user.grant_admin.idempotent", { actorClerkId: principal.clerkUserId, targetUserId: id });
      return;
    }
    const user = await usersRepository.findById(id);
    await withTransaction(async (tx) => {
      await userRolesRepository.insert(tx, id, "admin");
      await auditLogRepository.insertWithinTx(tx, principal.userId, "user.grant_admin", "user", id, {
        clerkUserId: user?.clerk_user_id ?? null,
        role: "admin",
      });
    });
    log.info("admin.user.grant_admin", { actorClerkId: principal.clerkUserId, targetUserId: id, outcome: "success" });
  },

  async revokeAdmin(principal: Principal, id: string): Promise<void> {
    if (principal.userId === id) throw ErrCannotModifySelf;
    const user = await usersRepository.findById(id);
    if (!user) throw ErrNotFound;
    const existingRoles = await userRolesRepository.findByUserId(id);
    if (!existingRoles.includes("admin")) {
      log.info("admin.user.revoke_admin.idempotent", { actorClerkId: principal.clerkUserId, targetUserId: id });
      return;
    }
    const adminCount = await usersRepository.countAdmins();
    if (adminCount <= 1) throw ErrLastAdminProtection;
    await withTransaction(async (tx) => {
      await userRolesRepository.delete(tx, id, "admin");
      await auditLogRepository.insertWithinTx(tx, principal.userId, "user.revoke_admin", "user", id, {
        clerkUserId: user.clerk_user_id,
        role: "admin",
      });
    });
    log.info("admin.user.revoke_admin", { actorClerkId: principal.clerkUserId, targetUserId: id, outcome: "success" });
  },

  async suspendUser(principal: Principal, id: string): Promise<void> {
    if (principal.userId === id) throw ErrCannotModifySelf;
    await assertNotDeleted(id);
    await withTransaction(async (tx) => {
      await usersRepository.updateStatus(tx, id, "suspended");
      await auditLogRepository.insertWithinTx(tx, principal.userId, "user.suspend", "user", id, {});
    });
    log.info("admin.user.suspend", { actorClerkId: principal.clerkUserId, targetUserId: id, outcome: "success" });
  },

  async activateUser(principal: Principal, id: string): Promise<void> {
    if (principal.userId === id) throw ErrCannotModifySelf;
    await assertNotDeleted(id);
    await withTransaction(async (tx) => {
      await usersRepository.updateStatus(tx, id, "active");
      await auditLogRepository.insertWithinTx(tx, principal.userId, "user.activate", "user", id, {});
    });
    log.info("admin.user.activate", { actorClerkId: principal.clerkUserId, targetUserId: id, outcome: "success" });
  },
};