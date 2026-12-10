import { vi, describe, it, expect, beforeEach, afterEach } from "vitest";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  currentUser: vi.fn(),
  getPool: vi.fn(),
  withTransaction: vi.fn(),
  validateDatabaseUrl: vi.fn(),
  pingDatabase: vi.fn(),
}));

vi.mock("@clerk/nextjs/server", () => ({
  auth: mocks.auth,
  currentUser: mocks.currentUser,
}));

vi.mock("@/lib/server/db", () => ({
  getPool: mocks.getPool,
  withTransaction: mocks.withTransaction,
  validateDatabaseUrl: mocks.validateDatabaseUrl,
  pingDatabase: mocks.pingDatabase,
  __resetPool: vi.fn(),
}));

import { applicationsService } from "@/lib/server/services/applications.service";
import { createFakePool, type FakePool } from "@/tests/helpers/mock-pool";
import {
  candidatePrincipal,
  employerPrincipal,
  clerkSession,
  clerkUser,
  seedPrincipalQueries,
  type PrincipalSeed,
} from "@/tests/helpers/principals";

const CANDIDATE_PROFILE_ID = "00000000-0000-1000-8000-0000000000c1";
const EMPLOYER_PROFILE_ID = "00000000-0000-1000-8000-0000000000a1";
const JOB_ID = "00000000-0000-1000-8000-0000000000j1";
const APPLICATION_ID = "00000000-0000-1000-8000-0000000000a2";

function setupAuth(seed: PrincipalSeed | null): void {
  if (seed === null) {
    mocks.auth.mockResolvedValue({ userId: null });
    mocks.currentUser.mockResolvedValue(null);
    return;
  }
  mocks.auth.mockResolvedValue(clerkSession(seed.clerkUserId));
  mocks.currentUser.mockResolvedValue(clerkUser(seed));
}

function setupPool(pool: FakePool, seed: PrincipalSeed | null): void {
  mocks.getPool.mockResolvedValue(pool);
  mocks.withTransaction.mockImplementation(
    async (cb: (tx: { query: FakePool["query"] }) => Promise<unknown>) => {
      return cb({ query: pool.query });
    },
  );
  if (seed) {
    seedPrincipalQueries(pool, seed);
  }
}

function seedCandidateProfile(pool: FakePool): void {
  pool.when("FROM candidate_profiles WHERE user_id", () => [
    { id: CANDIDATE_PROFILE_ID, user_id: "x", name: "Jane", profile_status: "published" },
  ]);
}

function seedEmployerProfile(pool: FakePool): void {
  pool.when("FROM employer_profiles WHERE user_id", () => [
    { id: EMPLOYER_PROFILE_ID, user_id: "x", organization: "Acme", account_status: "active" },
  ]);
}

function seedJob(pool: FakePool): void {
  pool.when("FROM jobs WHERE id = $1", () => [
    { id: JOB_ID, employer_id: EMPLOYER_PROFILE_ID, title: "Dev" },
  ]);
}

describe("applicationsService — contract", () => {
  let pool: FakePool;

  beforeEach(() => {
    pool = createFakePool();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe("applyForJob", () => {
    it("creates application with status pending", async () => {
      const seed = candidatePrincipal();
      setupAuth(seed);
      setupPool(pool, seed);
      seedCandidateProfile(pool);
      seedJob(pool);
      pool.when("INSERT INTO applications", () => [
        {
          id: APPLICATION_ID,
          candidate_id: CANDIDATE_PROFILE_ID,
          employer_id: EMPLOYER_PROFILE_ID,
          job_id: JOB_ID,
          status: "pending",
          message: "I am interested",
          created_at: new Date(),
          updated_at: new Date(),
        },
      ]);

      const app = await applicationsService.applyForJob(seed.clerkUserId, {
        jobId: JOB_ID,
        message: "I am interested",
      });

      expect(app.status).toBe("pending");
      expect(app.candidate_id).toBe(CANDIDATE_PROFILE_ID);
      expect(app.job_id).toBe(JOB_ID);
    });

    it("throws not_found when candidate profile missing", async () => {
      const seed = candidatePrincipal();
      setupAuth(seed);
      setupPool(pool, seed);
      pool.when("FROM candidate_profiles WHERE user_id", () => []);

      await expect(
        applicationsService.applyForJob(seed.clerkUserId, { jobId: JOB_ID, message: null }),
      ).rejects.toMatchObject({ code: "not_found" });
    });

    it("throws not_found when job missing", async () => {
      const seed = candidatePrincipal();
      setupAuth(seed);
      setupPool(pool, seed);
      seedCandidateProfile(pool);
      pool.when("FROM jobs WHERE id = $1", () => []);

      await expect(
        applicationsService.applyForJob(seed.clerkUserId, { jobId: JOB_ID, message: null }),
      ).rejects.toMatchObject({ code: "not_found" });
    });
  });

  describe("reviewApplication", () => {
    it("employer reviews application → status reviewed", async () => {
      const seed = employerPrincipal();
      setupAuth(seed);
      setupPool(pool, seed);
      seedEmployerProfile(pool);
      pool.when("FROM applications WHERE id = $1", () => [
        {
          id: APPLICATION_ID,
          candidate_id: CANDIDATE_PROFILE_ID,
          employer_id: EMPLOYER_PROFILE_ID,
          job_id: JOB_ID,
          status: "pending",
          message: null,
          created_at: new Date(),
          updated_at: new Date(),
        },
      ]);
      pool.when("UPDATE applications SET status", () => [
        {
          id: APPLICATION_ID,
          candidate_id: CANDIDATE_PROFILE_ID,
          employer_id: EMPLOYER_PROFILE_ID,
          job_id: JOB_ID,
          status: "reviewed",
          message: null,
          created_at: new Date(),
          updated_at: new Date(),
        },
      ]);

      const app = await applicationsService.reviewApplication(seed.clerkUserId, APPLICATION_ID, "reviewed");
      expect(app.status).toBe("reviewed");
    });

    it("rejects when employer does not own the job", async () => {
      const seed = employerPrincipal();
      setupAuth(seed);
      setupPool(pool, seed);
      seedEmployerProfile(pool);
      pool.when("FROM applications WHERE id = $1", () => [
        {
          id: APPLICATION_ID,
          candidate_id: CANDIDATE_PROFILE_ID,
          employer_id: "other-employer",
          job_id: JOB_ID,
          status: "pending",
          message: null,
          created_at: new Date(),
          updated_at: new Date(),
        },
      ]);

      await expect(
        applicationsService.reviewApplication(seed.clerkUserId, APPLICATION_ID, "reviewed"),
      ).rejects.toMatchObject({ code: "forbidden" });
    });

    it("rejects invalid review status", async () => {
      const seed = employerPrincipal();
      setupAuth(seed);
      setupPool(pool, seed);
      seedEmployerProfile(pool);

      await expect(
        applicationsService.reviewApplication(seed.clerkUserId, APPLICATION_ID, "pending"),
      ).rejects.toMatchObject({ code: "invalid_request" });
    });

    it("rejects when application already processed", async () => {
      const seed = employerPrincipal();
      setupAuth(seed);
      setupPool(pool, seed);
      seedEmployerProfile(pool);
      pool.when("FROM applications WHERE id = $1", () => [
        {
          id: APPLICATION_ID,
          candidate_id: CANDIDATE_PROFILE_ID,
          employer_id: EMPLOYER_PROFILE_ID,
          job_id: JOB_ID,
          status: "reviewed",
          message: null,
          created_at: new Date(),
          updated_at: new Date(),
        },
      ]);

      await expect(
        applicationsService.reviewApplication(seed.clerkUserId, APPLICATION_ID, "declined"),
      ).rejects.toMatchObject({ code: "conflict" });
    });
  });

  describe("withdrawApplication", () => {
    it("candidate withdraws own application", async () => {
      const seed = candidatePrincipal();
      setupAuth(seed);
      setupPool(pool, seed);
      seedCandidateProfile(pool);
      pool.when("FROM applications WHERE id = $1", () => [
        {
          id: APPLICATION_ID,
          candidate_id: CANDIDATE_PROFILE_ID,
          employer_id: EMPLOYER_PROFILE_ID,
          job_id: JOB_ID,
          status: "pending",
          message: null,
          created_at: new Date(),
          updated_at: new Date(),
        },
      ]);
      pool.when("UPDATE applications SET status", () => [
        {
          id: APPLICATION_ID,
          candidate_id: CANDIDATE_PROFILE_ID,
          employer_id: EMPLOYER_PROFILE_ID,
          job_id: JOB_ID,
          status: "withdrawn",
          message: null,
          created_at: new Date(),
          updated_at: new Date(),
        },
      ]);

      const app = await applicationsService.withdrawApplication(seed.clerkUserId, APPLICATION_ID);
      expect(app.status).toBe("withdrawn");
    });

    it("rejects when candidate does not own application", async () => {
      const seed = candidatePrincipal();
      setupAuth(seed);
      setupPool(pool, seed);
      seedCandidateProfile(pool);
      pool.when("FROM applications WHERE id = $1", () => [
        {
          id: APPLICATION_ID,
          candidate_id: "other-candidate",
          employer_id: EMPLOYER_PROFILE_ID,
          job_id: JOB_ID,
          status: "pending",
          message: null,
          created_at: new Date(),
          updated_at: new Date(),
        },
      ]);

      await expect(
        applicationsService.withdrawApplication(seed.clerkUserId, APPLICATION_ID),
      ).rejects.toMatchObject({ code: "forbidden" });
    });
  });

  describe("listForCandidate", () => {
    it("returns applications for the candidate", async () => {
      const seed = candidatePrincipal();
      setupAuth(seed);
      setupPool(pool, seed);
      seedCandidateProfile(pool);
      pool.when("FROM applications a", () => [
        {
          id: APPLICATION_ID,
          candidate_id: CANDIDATE_PROFILE_ID,
          employer_id: EMPLOYER_PROFILE_ID,
          job_id: JOB_ID,
          status: "pending",
          message: null,
          created_at: new Date(),
          updated_at: new Date(),
          candidate_name: "Jane",
          job_title: "Dev",
          employer_organization: "Acme",
        },
      ]);

      const apps = await applicationsService.listForCandidate(seed.clerkUserId);
      expect(apps).toHaveLength(1);
      expect(apps[0].job_title).toBe("Dev");
    });
  });
});