import { withTransaction } from "../db";
import type { Principal } from "../auth/principal";
import { verificationsRepository, type VerificationRow, type VerificationQueueRow } from "../repositories/verifications.repository";
import { candidateProfilesRepository } from "../repositories/candidate-profiles.repository";
import { employerProfilesRepository } from "../repositories/employer-profiles.repository";
import { auditLogRepository } from "../repositories/audit-log.repository";
import { usersRepository } from "../repositories/users.repository";
import { ErrAlreadyProcessed, ErrReasonRequired, ErrNotFound, ErrCannotReviewOwn } from "../errors";
import { log } from "../logger";
import { notificationsService } from "./notifications.service";
import { syncVerificationMetadataBestEffort } from "../clerk";

export interface DecideInput {
  decision: "approved" | "rejected";
  reason?: string;
}

export const verificationsService = {
  async decide(principal: Principal, verificationId: string, input: DecideInput): Promise<VerificationRow> {
    if (input.decision === "rejected" && (!input.reason || input.reason.trim().length === 0)) {
      throw ErrReasonRequired;
    }

    const { verification, employerProfile } = await withTransaction(async (tx) => {
      const verification = await verificationsRepository.decide(tx, {
        id: verificationId,
        status: input.decision === "approved" ? "approved" : "rejected",
        reviewerId: principal.userId,
        reviewNotes: input.reason ?? "",
        premiumCategoryAwarded: input.decision === "approved" ? "bronze" : null,
      });

      if (!verification) {
        throw ErrAlreadyProcessed;
      }

      let employerProfile: { user_id: string; id: string; organization: string } | null = null;

      if (verification.subject_type === "employer") {
        if (!verification.employer_id) {
          throw ErrNotFound;
        }
        const profile = await employerProfilesRepository.findById(verification.employer_id);
        if (!profile) {
          throw ErrNotFound;
        }
        if (profile.user_id === principal.userId) {
          throw ErrCannotReviewOwn;
        }
        employerProfile = profile;
        if (input.decision === "approved") {
          await employerProfilesRepository.updateAccountStatus(tx, profile.id, "active");
        }
      } else if (verification.candidate_id) {
        if (input.decision === "approved") {
          await candidateProfilesRepository.updateStatus(
            tx,
            verification.candidate_id,
            "verified",
            "verified",
          );
        } else {
          await candidateProfilesRepository.updateStatus(
            tx,
            verification.candidate_id,
            "requires-attention",
            "rejected",
          );
        }
      }

      await auditLogRepository.insertWithinTx(tx, principal.userId, "verification.decide", "verification", verificationId, {
        decision: input.decision,
        reason: input.reason ?? "",
        subjectType: verification.subject_type,
      });

      return { verification, employerProfile };
    });

    log.info("verification.decided", {
      verificationId,
      subjectType: verification.subject_type,
      decision: input.decision,
      reviewerId: principal.userId,
    });

    try {
      if (verification.subject_type === "employer" && employerProfile) {
        await notificationsService.notify({
          recipientId: employerProfile.user_id,
          type: input.decision === "approved" ? "verification_approved" : "verification_rejected",
          title: input.decision === "approved" ? "Verification approved" : "Verification rejected",
          body: input.decision === "approved"
            ? "Your employer account verification has been approved."
            : `Your employer account verification has been rejected. ${input.reason ?? ""}`,
          entityType: "verification",
          entityId: verificationId,
          emailContext: {
            organization: employerProfile.organization,
            reason: input.reason,
          },
        });
        const user = await usersRepository.findById(employerProfile.user_id);
        if (user) {
          await syncVerificationMetadataBestEffort(
            user.clerk_user_id,
            input.decision === "approved" ? "approved" : "rejected",
          );
        } else {
          log.warn("verification.clerk_user_id_not_found", {
            userId: employerProfile.user_id,
            verificationId,
          });
        }
      } else if (verification.candidate_id) {
        const candidateProfile = await candidateProfilesRepository.findById(verification.candidate_id);
        if (candidateProfile) {
          await notificationsService.notify({
            recipientId: candidateProfile.user_id,
            type: input.decision === "approved" ? "verification_approved" : "verification_rejected",
            title: input.decision === "approved" ? "Verification approved" : "Verification rejected",
            body: input.decision === "approved"
              ? "Your profile verification has been approved."
              : `Your profile verification has been rejected. ${input.reason ?? ""}`,
            entityType: "verification",
            entityId: verificationId,
            emailContext: {
              candidateName: candidateProfile.name,
              reason: input.reason,
            },
          });
        }
      }
    } catch (err) {
      log.warn("notification.verification_wiring_failed", {
        verificationId,
        err: err instanceof Error ? err.message : String(err),
      });
    }

    return verification;
  },

  async listQueue(limit: number, offset: number): Promise<VerificationQueueRow[]> {
    return verificationsRepository.listForQueue(limit, offset);
  },

  async listForCandidate(candidateId: string): Promise<VerificationRow[]> {
    return verificationsRepository.listForCandidate(candidateId);
  },

  async getById(id: string): Promise<VerificationRow | null> {
    const verification = await verificationsRepository.findById(id);
    if (!verification) {
      throw ErrNotFound;
    }
    return verification;
  },
};