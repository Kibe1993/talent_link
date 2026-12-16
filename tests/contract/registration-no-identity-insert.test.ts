import { vi, describe, it, expect, beforeEach, afterEach } from "vitest";

const mocks = vi.hoisted(() => ({
  findByClerkId: vi.fn(),
  upsertFromWebhook: vi.fn(),
  findByUserId: vi.fn(),
  insert: vi.fn(),
  candidateUpsert: vi.fn(),
  employerUpsert: vi.fn(),
  verificationsCreate: vi.fn(),
  findPendingForEmployer: vi.fn(),
  createForEmployer: vi.fn(),
  withTransaction: vi.fn(),
  auth: vi.fn(),
}));

vi.mock("@/lib/server/repositories/users.repository", () => ({
  usersRepository: {
    findByClerkId: mocks.findByClerkId,
    upsertFromWebhook: mocks.upsertFromWebhook,
    markDeleted: vi.fn(),
    updateStatus: vi.fn(),
    findById: vi.fn(),
    findByClerkIdOrEmail: vi.fn(),
    upsert: vi.fn(),
  },
  UserRow: {},
}));

vi.mock("@/lib/server/repositories/user-roles.repository", () => ({
  userRolesRepository: {
    findByUserId: mocks.findByUserId,
    insert: mocks.insert,
    deleteAllForUser: vi.fn(),
  },
}));

vi.mock("@/lib/server/repositories/candidate-profiles.repository", () => ({
  candidateProfilesRepository: {
    upsert: mocks.candidateUpsert,
    findByUserId: vi.fn().mockResolvedValue(null),
    findById: vi.fn().mockResolvedValue(null),
    softDeleteByUserId: vi.fn(),
    listDocuments: vi.fn().mockResolvedValue([]),
    listVideos: vi.fn().mockResolvedValue([]),
  },
}));

vi.mock("@/lib/server/repositories/employer-profiles.repository", () => ({
  employerProfilesRepository: {
    upsert: mocks.employerUpsert,
    findByUserId: vi.fn().mockResolvedValue(null),
    findById: vi.fn().mockResolvedValue(null),
    softDeleteByUserId: vi.fn(),
    updateLogo: vi.fn(),
  },
}));

vi.mock("@/lib/server/repositories/verifications.repository", () => ({
  verificationsRepository: {
    create: mocks.verificationsCreate,
    findPendingForEmployer: mocks.findPendingForEmployer,
    findPendingForCandidate: vi.fn().mockResolvedValue(null),
    createForEmployer: mocks.createForEmployer,
    findLatestForEmployer: vi.fn().mockResolvedValue(null),
  },
}));

vi.mock("@/lib/server/db", () => ({
  withTransaction: mocks.withTransaction,
  getPool: vi.fn(),
}));

vi.mock("@/lib/server/logger", () => ({
  log: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

vi.mock("@/lib/server/errors", () => ({
  DomainError: class DomainError extends Error {
    constructor(public code: string, public httpStatus: number, public title: string, message: string) { super(message); }
  },
  ErrEmailConflict: { code: "email_conflict", httpStatus: 409 },
  ErrDatabaseUnavailable: { code: "database_unavailable", httpStatus: 503 },
  ErrConflict: { code: "conflict", httpStatus: 409 },
  ErrValidation: { code: "validation_error", httpStatus: 400 },
}));

vi.mock("@/lib/config", () => ({
  clerkConfigured: true,
}));

vi.mock("@clerk/nextjs/server", () => ({
  auth: mocks.auth,
}));

vi.mock("@/lib/server/clerk", () => ({
  syncRoleMetadataBestEffort: vi.fn(),
  syncVerificationMetadataBestEffort: vi.fn(),
  getClerkBackend: vi.fn(),
}));

vi.mock("@/lib/messages", () => ({
  t: (key: string) => key,
}));

vi.mock("next/navigation", () => ({
  redirect: vi.fn(),
}));

vi.mock("next/headers", () => ({
  headers: vi.fn().mockResolvedValue(new Headers()),
}));

vi.mock("@/lib/marketplace/store", () => ({
  marketplace: {
    syncClerk: vi.fn(),
    deleteUser: vi.fn(),
    profileForUser: vi.fn(),
    profile: vi.fn(),
    search: vi.fn().mockResolvedValue([]),
    viewer: vi.fn(),
  },
}));

vi.mock("@/lib/marketplace/catalog", () => ({
  counties: [],
  fieldBelongs: vi.fn(),
  fieldsFor: vi.fn().mockReturnValue([]),
  isCategory: vi.fn(),
  qualifications: [],
  rateLabels: [],
}));

vi.mock("@/lib/marketplace/payments", () => ({
  isPlan: vi.fn(),
  isProvider: vi.fn(),
  normalizeKenyaPhone: vi.fn(),
  providerMode: "live",
}));

vi.mock("@/lib/marketplace/session", () => ({
  clearSession: vi.fn(),
  setSession: vi.fn(),
}));

vi.mock("@/lib/marketplace/accounts", () => ({
  dashboardPath: vi.fn((r: string) => `/dashboard/${r}`),
  isAccount: vi.fn(),
}));

vi.mock("@/lib/marketplace/types", () => ({
  availabilities: [],
  employmentTypes: [],
}));

vi.mock("@/lib/marketplace/onboarding", () => ({
  emptyCandidateDetails: {},
  parseCandidateDetails: vi.fn(),
  parseEmployerDetails: vi.fn(),
}));

vi.mock("@/lib/marketplace/safe-json", () => ({
  safeParseJson: vi.fn(),
}));

vi.mock("@/lib/server/uploads", () => ({
  validateFile: vi.fn(),
}));

vi.mock("@/lib/server/media/media-upload.service", () => ({
  uploadMedia: vi.fn(),
}));

vi.mock("@/lib/server/storage", () => ({
  uploadFile: vi.fn(),
}));

vi.mock("@/lib/server/services/applications.service", () => ({
  applicationsService: { create: vi.fn(), listForCandidate: vi.fn() },
}));

vi.mock("@/lib/server/services/events.service", () => ({
  eventsService: { recordProfileView: vi.fn(), recordSearch: vi.fn() },
}));

vi.mock("@/lib/server/services/messages.service", () => ({
  messagesService: { send: vi.fn(), list: vi.fn() },
}));

vi.mock("@/lib/server/validations/application.schema", () => ({
  applicationStructuredDataSchema: { parse: vi.fn() },
}));

vi.mock("@/lib/server/resume/resume-parser", () => ({
  extract: vi.fn(),
}));

vi.mock("@/lib/server/rate-limit", () => ({
  rateLimit: vi.fn().mockResolvedValue(undefined),
}));

import { persistCandidateToSupabase, persistEmployerToSupabase } from "@/lib/marketplace/actions";

const candidateData = {
  name: "Jane",
  headline: "Developer",
  field: "IT",
  qualification: "BSc",
  years: "5",
  availability: "full-time",
  rateLabel: "KES 100k",
  bio: "Bio",
  skills: "React,Node",
  phone: "0700",
  email: "jane@x.com",
  visible: true,
};

const employerData = {
  organization: "Acme",
  about: "About",
  contactName: "Boss",
  contactTitle: "CEO",
  contactPhone: "0700",
  businessLocation: "Nairobi",
  website: "https://acme.com",
  details: {},
};

describe("persistCandidateToSupabase — no identity insert", () => {
  beforeEach(() => {
    mocks.auth.mockResolvedValue({ userId: "clerk_1" });
    mocks.withTransaction.mockImplementation(async (cb: (tx: unknown) => Promise<unknown>) => cb({}));
    mocks.candidateUpsert.mockResolvedValue({ id: "profile_1", user_id: "uuid_1" });
    mocks.verificationsCreate.mockResolvedValue(undefined);
  });

  afterEach(() => vi.clearAllMocks());

  it("happy path: resolves identity, verifies role, upserts profile with internal user ID", async () => {
    mocks.findByClerkId.mockResolvedValue({ id: "uuid_1", clerk_user_id: "clerk_1", email: "jane@x.com", status: "active", created_at: new Date(), updated_at: new Date() });
    mocks.findByUserId.mockResolvedValue(["candidate"]);

    const result = await persistCandidateToSupabase("clerk_1", candidateData);

    expect(result).toEqual({ ok: true, profileId: "profile_1" });
    expect(mocks.upsertFromWebhook).not.toHaveBeenCalled();
    expect(mocks.findByClerkId).toHaveBeenCalledWith("clerk_1");
    expect(mocks.candidateUpsert).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ userId: "uuid_1" }),
    );
  });

  it("identity missing: returns error, does NOT upsert profile or insert identity", async () => {
    mocks.findByClerkId.mockResolvedValue(null);

    const result = await persistCandidateToSupabase("clerk_1", candidateData);

    expect(result.ok).toBe(false);
    expect(result).toHaveProperty("error", expect.stringContaining("not yet synchronized"));
    expect(mocks.candidateUpsert).not.toHaveBeenCalled();
    expect(mocks.upsertFromWebhook).not.toHaveBeenCalled();
  });

  it("role mismatch: returns error, does NOT upsert profile", async () => {
    mocks.findByClerkId.mockResolvedValue({ id: "uuid_1", clerk_user_id: "clerk_1", email: "jane@x.com", status: "active", created_at: new Date(), updated_at: new Date() });
    mocks.findByUserId.mockResolvedValue(["employer"]);

    const result = await persistCandidateToSupabase("clerk_1", candidateData);

    expect(result.ok).toBe(false);
    expect(result).toHaveProperty("error", expect.stringContaining("candidates only"));
    expect(mocks.candidateUpsert).not.toHaveBeenCalled();
  });
});

describe("persistEmployerToSupabase — no identity insert", () => {
  beforeEach(() => {
    mocks.auth.mockResolvedValue({ userId: "clerk_2" });
    mocks.withTransaction.mockImplementation(async (cb: (tx: unknown) => Promise<unknown>) => cb({}));
    mocks.employerUpsert.mockResolvedValue({ id: "profile_2", user_id: "uuid_2" });
    mocks.findPendingForEmployer.mockResolvedValue(null);
    mocks.createForEmployer.mockResolvedValue(undefined);
  });

  afterEach(() => vi.clearAllMocks());

  it("happy path: resolves identity, verifies role, upserts profile with internal user ID", async () => {
    mocks.findByClerkId.mockResolvedValue({ id: "uuid_2", clerk_user_id: "clerk_2", email: "boss@acme.com", status: "active", created_at: new Date(), updated_at: new Date() });
    mocks.findByUserId.mockResolvedValue(["employer"]);

    const result = await persistEmployerToSupabase("clerk_2", "boss@acme.com", employerData);

    expect(result).toEqual({ ok: true, profileId: "profile_2" });
    expect(mocks.upsertFromWebhook).not.toHaveBeenCalled();
    expect(mocks.findByClerkId).toHaveBeenCalledWith("clerk_2");
    expect(mocks.employerUpsert).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ userId: "uuid_2" }),
    );
  });

  it("role mismatch: returns error, does NOT upsert profile", async () => {
    mocks.findByClerkId.mockResolvedValue({ id: "uuid_2", clerk_user_id: "clerk_2", email: "boss@acme.com", status: "active", created_at: new Date(), updated_at: new Date() });
    mocks.findByUserId.mockResolvedValue(["candidate"]);

    const result = await persistEmployerToSupabase("clerk_2", "boss@acme.com", employerData);

    expect(result.ok).toBe(false);
    expect(result).toHaveProperty("error", expect.stringContaining("employers only"));
    expect(mocks.employerUpsert).not.toHaveBeenCalled();
  });
});