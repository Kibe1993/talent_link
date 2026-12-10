import { withTransaction } from "../db";
import { applicationsRepository, type ApplicationRow, type ApplicationWithDetailsRow } from "../repositories/applications.repository";
import { candidateProfilesRepository } from "../repositories/candidate-profiles.repository";
import { employerProfilesRepository } from "../repositories/employer-profiles.repository";
import { ErrNotFound, ErrForbidden, ErrConflict, ErrValidation } from "../errors";
import { log } from "../logger";
import { notificationsService } from "./notifications.service";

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
};

async function queryJob(jobId: string): Promise<{ id: string; employer_id: string; title: string } | null> {
  const { getPool } = await import("../db");
  const rows = await (await getPool()).query<{ id: string; employer_id: string; title: string }>(
    `SELECT id, employer_id, title FROM jobs WHERE id = $1`,
    [jobId],
  );
  return rows[0] ?? null;
}

function isUniqueViolation(err: unknown): boolean {
  if (err !== null && typeof err === "object" && "code" in err) {
    return (err as { code: string }).code === "23505";
  }
  return false;
}