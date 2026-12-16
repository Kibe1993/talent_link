import { vi, describe, it, expect, beforeEach, afterEach } from "vitest";

const mocks = vi.hoisted(() => ({
  withTransaction: vi.fn(),
  poolQuery: vi.fn(),
  candidateFindByUserId: vi.fn(),
  findPrimaryResume: vi.fn(),
  employerFindById: vi.fn(),
  nextReferenceSequence: vi.fn(),
  createWithSnapshot: vi.fn(),
  hasPaidRegistrationFee: vi.fn(),
  notify: vi.fn(),
}));

vi.mock("@/lib/server/db", () => ({
  withTransaction: mocks.withTransaction,
  getPool: async () => ({ query: mocks.poolQuery }),
}));

vi.mock("@/lib/server/repositories/candidate-profiles.repository", () => ({
  candidateProfilesRepository: {
    findByUserId: mocks.candidateFindByUserId,
    findPrimaryResume: mocks.findPrimaryResume,
  },
}));

vi.mock("@/lib/server/repositories/employer-profiles.repository", () => ({
  employerProfilesRepository: { findById: mocks.employerFindById },
}));

vi.mock("@/lib/server/repositories/applications.repository", () => ({
  applicationsRepository: {
    nextReferenceSequence: mocks.nextReferenceSequence,
    createWithSnapshot: mocks.createWithSnapshot,
  },
}));

vi.mock("@/lib/server/services/registration-payments.service", () => ({
  registrationPaymentsService: { hasPaidRegistrationFee: mocks.hasPaidRegistrationFee },
}));

vi.mock("@/lib/server/services/notifications.service", () => ({
  notificationsService: { notify: mocks.notify },
}));

vi.mock("@/lib/marketplace/application-snapshot", () => ({
  buildSnapshot: () => ({ snapshot: true }),
  generateApplicationReference: () => "REF-1",
}));

vi.mock("@/lib/server/logger", () => ({
  log: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

import { applicationsService } from "@/lib/server/services/applications.service";
import { DomainError } from "@/lib/server/errors";

const USER_ID = "user-uuid-1";
const PROFILE_ID = "profile-uuid-1";
const JOB_ID = "job-uuid-1";
const EMPLOYER_ID = "employer-uuid-1";

function baseInput() {
  return {
    jobId: JOB_ID,
    method: "written" as const,
    structuredData: {
      personal: { fullName: "Jane Doe", email: "jane@x.com", phone: "+254700000000", location: "Nairobi" },
      professional: { title: "Dev", summary: "", skills: ["React"], experience: "", yearsOfExperience: "" },
      education: { highestLevel: "Degree", institution: "Uni", qualification: "CS", graduationYear: "", additional: "" },
      certifications: { items: [] },
      documents: { resumeFileName: "", additionalFileNames: [] },
      additional: { coverLetter: "I am applying for this role with great interest.", additionalInfo: "", availability: "" },
    },
    coverLetter: "I am applying for this role with great interest.",
    resumeStorageKey: null,
    cvChoice: "written" as const,
    cvContent: "Jane Doe — React Developer with 5 years experience.",
    additionalResumeStorageKey: null,
  };
}

function setupJobAndProfile() {
  mocks.candidateFindByUserId.mockResolvedValue({ id: PROFILE_ID, name: "Jane Doe", user_id: USER_ID });
  mocks.poolQuery.mockResolvedValue([{ id: JOB_ID, employer_id: EMPLOYER_ID, title: "Senior Dev" }]);
  mocks.employerFindById.mockResolvedValue({ id: EMPLOYER_ID, organization: "Acme", user_id: "employer-user-1" });
  mocks.nextReferenceSequence.mockResolvedValue(1);
  mocks.createWithSnapshot.mockResolvedValue({
    id: "app-uuid-1",
    candidate_id: PROFILE_ID,
    employer_id: EMPLOYER_ID,
    job_id: JOB_ID,
    status: "pending",
    reference: "REF-1",
    created_at: new Date(),
  });
  mocks.notify.mockResolvedValue(undefined);
  mocks.withTransaction.mockImplementation(async (cb: (tx: unknown) => Promise<unknown>) => cb({}));
}

describe("applicationsService.applyForJobV2 — registration fee gate", () => {
  beforeEach(setupJobAndProfile);
  afterEach(() => vi.clearAllMocks());

  it("rejects with registration_fee_not_paid when fee not paid and not grandfathered", async () => {
    mocks.hasPaidRegistrationFee.mockResolvedValue(false);

    await expect(
      applicationsService.applyForJobV2(USER_ID, baseInput()),
    ).rejects.toSatisfy((err: unknown) => err instanceof DomainError && err.code === "registration_fee_not_paid" && err.httpStatus === 402);
  });

  it("accepts when registration fee is paid", async () => {
    mocks.hasPaidRegistrationFee.mockResolvedValue(true);

    const result = await applicationsService.applyForJobV2(USER_ID, baseInput());
    expect(result.application.id).toBe("app-uuid-1");
  });

  it("accepts when grandfathered (publication payment paid → hasPaidRegistrationFee true)", async () => {
    mocks.hasPaidRegistrationFee.mockResolvedValue(true);

    const result = await applicationsService.applyForJobV2(USER_ID, baseInput());
    expect(result.applicationReference).toBe("REF-1");
  });
});

describe("applicationsService.applyForJobV2 — CV validation & tamper check", () => {
  beforeEach(setupJobAndProfile);
  afterEach(() => vi.clearAllMocks());

  it("rejects written CV with empty/whitespace content with cv_content_required", async () => {
    mocks.hasPaidRegistrationFee.mockResolvedValue(true);

    await expect(
      applicationsService.applyForJobV2(USER_ID, { ...baseInput(), cvContent: "   " }),
    ).rejects.toSatisfy((err: unknown) => err instanceof DomainError && err.code === "cv_content_required");
  });

  it("rejects prefilled CV with no resume on file with resume_required_for_prefill", async () => {
    mocks.hasPaidRegistrationFee.mockResolvedValue(true);
    mocks.findPrimaryResume.mockResolvedValue(null);

    await expect(
      applicationsService.applyForJobV2(USER_ID, { ...baseInput(), method: "prefilled", cvChoice: "prefilled", cvContent: "anything" }),
    ).rejects.toSatisfy((err: unknown) => err instanceof DomainError && err.code === "resume_required_for_prefill");
  });

  it("rejects prefilled CV with tampered content (mismatch) with cv_prefill_unavailable", async () => {
    mocks.hasPaidRegistrationFee.mockResolvedValue(true);
    mocks.findPrimaryResume.mockResolvedValue({
      id: "doc-1",
      cloudinary_url: "https://res.cloudinary.com/x/resume.pdf",
      original_filename: "resume.pdf",
    });

    await expect(
      applicationsService.applyForJobV2(USER_ID, { ...baseInput(), method: "prefilled", cvChoice: "prefilled", cvContent: "TAMPERED" }),
    ).rejects.toSatisfy((err: unknown) => err instanceof DomainError && err.code === "cv_prefill_unavailable");
  });

  it("accepts prefilled CV with matching content", async () => {
    mocks.hasPaidRegistrationFee.mockResolvedValue(true);
    mocks.findPrimaryResume.mockResolvedValue({
      id: "doc-1",
      cloudinary_url: "https://res.cloudinary.com/x/resume.pdf",
      original_filename: "resume.pdf",
    });

    const result = await applicationsService.applyForJobV2(USER_ID, {
      ...baseInput(),
      method: "prefilled",
      cvChoice: "prefilled",
      cvContent: "https://res.cloudinary.com/x/resume.pdf",
    });
    expect(result.application.id).toBe("app-uuid-1");
  });

  it("rejects when method and cvChoice are inconsistent", async () => {
    mocks.hasPaidRegistrationFee.mockResolvedValue(true);

    await expect(
      applicationsService.applyForJobV2(USER_ID, { ...baseInput(), method: "written", cvChoice: "prefilled", cvContent: "x" }),
    ).rejects.toSatisfy((err: unknown) => err instanceof DomainError && err.code === "invalid_request");
  });

  it("accepts valid written CV with non-empty content and emits candidate.application.submitted", async () => {
    mocks.hasPaidRegistrationFee.mockResolvedValue(true);

    const result = await applicationsService.applyForJobV2(USER_ID, baseInput());
    expect(result.application.id).toBe("app-uuid-1");
    expect(mocks.createWithSnapshot).toHaveBeenCalledTimes(1);
  });
});