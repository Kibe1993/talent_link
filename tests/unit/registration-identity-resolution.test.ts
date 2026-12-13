import { vi, describe, it, expect, afterEach } from "vitest";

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
  clerkConfigured: false,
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

import { resolveExistingIdentity, requireRole } from "@/lib/marketplace/actions";

describe("resolveExistingIdentity", () => {
  afterEach(() => vi.clearAllMocks());

  it("returns ok:true with user when findByClerkId returns an active user", async () => {
    const userRow = { id: "uuid_1", clerk_user_id: "clerk_1", email: "a@x.com", status: "active", created_at: new Date(), updated_at: new Date() };
    mocks.findByClerkId.mockResolvedValue(userRow);

    const result = await resolveExistingIdentity("clerk_1");

    expect(result).toEqual({ ok: true, user: userRow });
    expect(mocks.findByClerkId).toHaveBeenCalledWith("clerk_1");
  });

  it("returns ok:false when findByClerkId returns null", async () => {
    mocks.findByClerkId.mockResolvedValue(null);

    const result = await resolveExistingIdentity("clerk_missing");

    expect(result).toEqual({ ok: false, code: "identity_not_synchronized" });
  });

  it("returns ok:false when user status is deleted", async () => {
    mocks.findByClerkId.mockResolvedValue({ id: "uuid_1", clerk_user_id: "clerk_1", email: "a@x.com", status: "deleted", created_at: new Date(), updated_at: new Date() });

    const result = await resolveExistingIdentity("clerk_1");

    expect(result).toEqual({ ok: false, code: "identity_not_synchronized" });
  });

  it("does NOT call upsertFromWebhook", async () => {
    mocks.findByClerkId.mockResolvedValue(null);

    await resolveExistingIdentity("clerk_1");

    expect(mocks.upsertFromWebhook).not.toHaveBeenCalled();
  });
});

describe("requireRole", () => {
  afterEach(() => vi.clearAllMocks());

  it("returns ok:true when user has the expected role", async () => {
    mocks.findByUserId.mockResolvedValue(["candidate"]);

    const result = await requireRole("uuid_1", "candidate");

    expect(result).toEqual({ ok: true });
  });

  it("returns ok:false with roles when user has a different role", async () => {
    mocks.findByUserId.mockResolvedValue(["employer"]);

    const result = await requireRole("uuid_1", "candidate");

    expect(result).toEqual({ ok: false, code: "role_mismatch", roles: ["employer"] });
  });

  it("returns ok:false with empty roles when user has no roles", async () => {
    mocks.findByUserId.mockResolvedValue([]);

    const result = await requireRole("uuid_1", "candidate");

    expect(result).toEqual({ ok: false, code: "role_mismatch", roles: [] });
  });

  it("returns ok:true for multi-role user when one role matches", async () => {
    mocks.findByUserId.mockResolvedValue(["candidate", "employer"]);

    const result = await requireRole("uuid_1", "employer");

    expect(result).toEqual({ ok: true });
  });

  it("does NOT call userRolesRepository.insert", async () => {
    mocks.findByUserId.mockResolvedValue(["candidate"]);

    await requireRole("uuid_1", "candidate");

    expect(mocks.insert).not.toHaveBeenCalled();
  });
});