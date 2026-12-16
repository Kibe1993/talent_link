import { withTransaction } from "../db";
import { applicationsRepository, type ApplicationRow, type ApplicationWithDetailsRow, type ApplicationMethod } from "../repositories/applications.repository";
import { candidateProfilesRepository } from "../repositories/candidate-profiles.repository";
import { employerProfilesRepository } from "../repositories/employer-profiles.repository";
import { ErrNotFound, ErrForbidden, ErrConflict, ErrValidation, DomainError } from "../errors";
import { log } from "../logger";
import { notificationsService } from "./notifications.service";
import { registrationPaymentsService } from "./registration-payments.service";
import { buildSnapshot, generateApplicationReference } from "@/lib/marketplace/application-snapshot";
import type { ApplicationStructuredData } from "@/lib/server/validations/application.schema";

export interface ApplyForJobInput {
  jobId: string;
  message: string | null;
}

const ALLOWED_REVIEW_STATUSES = new Set(["reviewed", "declined"]);
const ALLOWED_CANDIDATE_STATUSES = new Set(["withdrawn"]);

export const applicationsService = {
  async applyForJob(userId: string, input: ApplyForJobInput): Promise<ApplicationRow> {
    const candidateProfile = await candidateProfilesRepository.findByUserId(userId);
    if (!candidateProfile) {
      throw ErrNotFound;
    }

    const job = await queryJob(input.jobId);
    if (!job) {
      throw ErrNotFound;
    }

    const application = await withTransaction(async (tx) => {
      try {
        const application = await applicationsRepository.create(tx, {
          candidateId: candidateProfile.id,
          employerId: job.employer_id,
          jobId: input.jobId,
          message: input.message,
        });
        log.info("application.created", {
          applicationId: application.id,
          candidateId: candidateProfile.id,
          jobId: input.jobId,
        });
        return application;
      } catch (err) {
        if (isUniqueViolation(err)) {
          throw ErrConflict;
        }
        throw err;
      }
    });

    try {
      const employerProfile = await employerProfilesRepository.findById(job.employer_id);
      if (employerProfile) {
        await notificationsService.notify({
          recipientId: employerProfile.user_id,
          type: "application_submitted",
          title: "New job application",
          body: `A candidate has applied to your job posting.`,
          entityType: "application",
          entityId: application.id,
          emailContext: {
            employerName: employerProfile.organization,
            jobTitle: job.title,
            candidateName: candidateProfile.name,
          },
        });
      }
    } catch (err) {
      log.warn("notification.application_wiring_failed", {
        applicationId: application.id,
        err: err instanceof Error ? err.message : String(err),
      });
    }

    return application;
  },

  async reviewApplication(userId: string, applicationId: string, status: string): Promise<ApplicationRow> {
    if (!ALLOWED_REVIEW_STATUSES.has(status)) {
      throw ErrValidation;
    }

    const employerProfile = await employerProfilesRepository.findByUserId(userId);
    if (!employerProfile) {
      throw ErrNotFound;
    }

    const application = await applicationsRepository.findById(applicationId);
    if (!application) {
      throw ErrNotFound;
    }

    if (application.employer_id !== employerProfile.id) {
      throw ErrForbidden;
    }

    if (application.status !== "pending") {
      throw ErrConflict;
    }

    return withTransaction(async (tx) => {
      const updated = await applicationsRepository.updateStatus(tx, applicationId, status);
      if (!updated) {
        throw ErrNotFound;
      }
      log.info("application.reviewed", { applicationId, status });
      return updated;
    });
  },

  async withdrawApplication(userId: string, applicationId: string): Promise<ApplicationRow> {
    const candidateProfile = await candidateProfilesRepository.findByUserId(userId);
    if (!candidateProfile) {
      throw ErrNotFound;
    }

    const application = await applicationsRepository.findById(applicationId);
    if (!application) {
      throw ErrNotFound;
    }

    if (application.candidate_id !== candidateProfile.id) {
      throw ErrForbidden;
    }

    if (application.status !== "pending") {
      throw ErrConflict;
    }

    return withTransaction(async (tx) => {
      const updated = await applicationsRepository.updateStatus(tx, applicationId, "withdrawn");
      if (!updated) {
        throw ErrNotFound;
      }
      log.info("application.withdrawn", { applicationId });
      return updated;
    });
  },

  async listForCandidate(userId: string): Promise<ApplicationWithDetailsRow[]> {
    const candidateProfile = await candidateProfilesRepository.findByUserId(userId);
    if (!candidateProfile) {
      throw ErrNotFound;
    }
    return applicationsRepository.listForCandidate(candidateProfile.id);
  },

  async listForJob(userId: string, jobId: string): Promise<ApplicationWithDetailsRow[]> {
    const employerProfile = await employerProfilesRepository.findByUserId(userId);
    if (!employerProfile) {
      throw ErrNotFound;
    }
    return applicationsRepository.listForJob(jobId);
  },

  async applyForJobV2(userId: string, input: {
    jobId: string;
    method: ApplicationMethod;
    structuredData: ApplicationStructuredData;
    coverLetter: string;
    resumeStorageKey?: string | null;
    cvChoice?: ApplicationMethod | null;
    cvContent?: string | null;
    additionalResumeStorageKey?: string | null;
  }): Promise<{ application: ApplicationRow; applicationReference: string }> {
    const candidateProfile = await candidateProfilesRepository.findByUserId(userId);
    if (!candidateProfile) {
      throw ErrNotFound;
    }

    const job = await queryJobWithDetails(input.jobId);
    if (!job) {
      throw ErrNotFound;
    }

    const feePaid = await registrationPaymentsService.hasPaidRegistrationFee(candidateProfile.id);
    if (!feePaid) {
      throw new DomainError(
        "registration_fee_not_paid",
        402,
        "Registration fee not paid",
        "Pay the one-time registration fee to unlock job applications.",
      );
    }

    if (input.cvChoice && input.cvChoice !== input.method) {
      throw new DomainError(
        "invalid_request",
        400,
        "CV choice mismatch",
        "CV choice and method must match.",
      );
    }

    if (input.method === "written") {
      const content = input.cvContent ?? "";
      if (content.trim().length === 0) {
        throw new DomainError(
          "cv_content_required",
          400,
          "CV content required",
          "Please write your CV content before submitting.",
        );
      }
    }

    if (input.method === "prefilled") {
      const resume = await candidateProfilesRepository.findPrimaryResume(candidateProfile.id);
      if (!resume) {
        throw new DomainError(
          "resume_required_for_prefill",
          400,
          "Resume required",
          "You have no resume on file to prefill from. Please write a new CV or upload a resume.",
        );
      }
      const expectedContent = resume.cloudinary_url ?? resume.original_filename ?? "";
      if (input.cvContent !== expectedContent) {
        log.warn("candidate.application.cv.tamper_rejected", {
          candidateId: candidateProfile.id,
          jobId: input.jobId,
        });
        throw new DomainError(
          "cv_prefill_unavailable",
          400,
          "CV prefill unavailable",
          "Your uploaded CV could not be verified. Please try again or write a new CV.",
        );
      }
    }

    const employerProfile = await employerProfilesRepository.findById(job.employer_id);
    const sequence = await applicationsRepository.nextReferenceSequence();
    const applicationReference = generateApplicationReference(sequence);
    const snapshot = buildSnapshot({
      structuredData: input.structuredData,
      jobTitle: job.title,
      employerName: employerProfile?.organization ?? "",
      applicationReference,
    });

    const application = await withTransaction(async (tx) => {
      try {
        const row = await applicationsRepository.createWithSnapshot(tx, {
          candidateId: candidateProfile.id,
          employerId: job.employer_id,
          jobId: input.jobId,
          message: input.coverLetter,
          method: input.method,
          structuredData: input.structuredData as unknown as Record<string, unknown>,
          snapshot: snapshot as unknown as Record<string, unknown>,
          resumeStorageKey: input.resumeStorageKey ?? null,
          applicationReference,
          cvChoice: input.cvChoice ?? null,
          cvContent: input.cvContent ?? null,
          additionalResumeStorageKey: input.additionalResumeStorageKey ?? null,
        });
        log.info("application.created_v2", {
          applicationId: row.id,
          candidateId: candidateProfile.id,
          jobId: input.jobId,
          method: input.method,
          reference: applicationReference,
        });
        return row;
      } catch (err) {
        if (isUniqueViolation(err)) {
          throw ErrConflict;
        }
        throw err;
      }
    });

    log.info("candidate.application.submitted", {
      applicationId: application.id,
      candidateId: candidateProfile.id,
      jobId: input.jobId,
      cvChoice: input.cvChoice ?? input.method,
    });

    try {
      if (employerProfile) {
        await notificationsService.notify({
          recipientId: employerProfile.user_id,
          type: "application_submitted",
          title: "New job application",
          body: `A candidate has applied to your job posting.`,
          entityType: "application",
          entityId: application.id,
          emailContext: {
            employerName: employerProfile.organization,
            jobTitle: job.title,
            candidateName: candidateProfile.name,
          },
        });
      }
    } catch (err) {
      log.warn("notification.application_wiring_failed", {
        applicationId: application.id,
        err: err instanceof Error ? err.message : String(err),
      });
    }

    try {
      await notificationsService.notify({
        recipientId: userId,
        type: "application_confirmation",
        title: "Application submitted",
        body: `Your application for ${job.title} has been received.`,
        entityType: "application",
        entityId: application.id,
        emailContext: {
          candidateName: candidateProfile.name,
          jobTitle: job.title,
          employerName: employerProfile?.organization ?? "",
          applicationReference,
          submittedAt: application.created_at.toISOString(),
        },
      });
    } catch (err) {
      log.warn("notification.application_confirmation_failed", {
        applicationId: application.id,
        err: err instanceof Error ? err.message : String(err),
      });
    }

    return { application, applicationReference };
  },
};

async function queryJob(jobId: string): Promise<{ id: string; employer_id: string; title: string } | null> {
  const { getPool } = await import("../db");
  const rows = await (await getPool()).query<{ id: string; employer_id: string; title: string }>(
    `SELECT id, employer_id, title FROM jobs WHERE id = $1`,
    [jobId],
  );
  return rows[0] ?? null;
}

async function queryJobWithDetails(jobId: string): Promise<{ id: string; employer_id: string; title: string } | null> {
  return queryJob(jobId);
}

function isUniqueViolation(err: unknown): boolean {
  if (err !== null && typeof err === "object" && "code" in err) {
    return (err as { code: string }).code === "23505";
  }
  return false;
}