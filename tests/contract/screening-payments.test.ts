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

import { screeningPaymentsService } from "@/lib/server/services/screening-payments.service";
import { createFakePool, type FakePool } from "@/tests/helpers/mock-pool";
import {
  candidatePrincipal,
  clerkSession,
  clerkUser,
  seedPrincipalQueries,
  type PrincipalSeed,
} from "@/tests/helpers/principals";

const CANDIDATE_PROFILE_ID = "00000000-0000-1000-8000-0000000000c1";
const SCREENING_PACKAGE_ID = "00000000-0000-1000-8000-0000000000p1";
const SCREENING_PAYMENT_ID = "00000000-0000-1000-8000-0000000000s1";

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
    async (cb: (tx: { query: FakePool["query"] }) => Promise<unknown>) => cb({ query: pool.query }),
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

function seedScreeningPackage(pool: FakePool): void {
  pool.when("FROM packages WHERE id = $1", () => [
    {
      id: SCREENING_PACKAGE_ID,
      name: "Background Check",
      description: "Background screening",
      price_cents: 50000,
      currency: "KES",
      access_duration_days: 0,
      contact_unlock_limit: 0,
      permitted_features: ["screening"],
      package_type: "candidate-screening",
      active: true,
      created_at: new Date(),
      updated_at: new Date(),
      deleted_at: null,
    },
  ]);
}

function seedEmployerPackage(pool: FakePool): void {
  pool.when("FROM packages WHERE id = $1", () => [
    {
      id: "00000000-0000-1000-8000-0000000000p2",
      name: "Bronze",
      description: "Employer access",
      price_cents: 100000,
      currency: "KES",
      access_duration_days: 30,
      contact_unlock_limit: 5,
      permitted_features: ["view_profiles"],
      package_type: "employer-access",
      active: true,
      created_at: new Date(),
      updated_at: new Date(),
      deleted_at: null,
    },
  ]);
}

function makeScreeningPayment(overrides: Partial<{
  id: string;
  candidate_id: string;
  package_id: string;
  provider: string;
  provider_ref: string;
  status: string;
  amount_cents: number;
  currency: string;
  phone: string | null;
  paid_at: Date | null;
}> = {}) {
  return {
    id: SCREENING_PAYMENT_ID,
    candidate_id: CANDIDATE_PROFILE_ID,
    package_id: SCREENING_PACKAGE_ID,
    provider: "mpesa",
    provider_ref: "ref-1",
    status: "pending",
    amount_cents: 50000,
    currency: "KES",
    phone: "+254700000000",
    paid_at: null,
    created_at: new Date(),
    updated_at: new Date(),
    ...overrides,
  };
}

describe("screeningPaymentsService — contract", () => {
  let pool: FakePool;

  beforeEach(() => {
    pool = createFakePool();
    mocks.getPool.mockResolvedValue(pool);
    mocks.withTransaction.mockImplementation(
      async (cb: (tx: { query: FakePool["query"] }) => Promise<unknown>) => cb({ query: pool.query }),
    );
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe("initiate", () => {
    it("creates a pending screening payment for a valid screening package", async () => {
      const seed = candidatePrincipal();
      setupAuth(seed);
      setupPool(pool, seed);
      seedCandidateProfile(pool);
      seedScreeningPackage(pool);
      const payment = makeScreeningPayment();
      pool.when("INSERT INTO screening_payments", () => [payment]);

      const result = await screeningPaymentsService.initiate({
        candidateUserId: seed.clerkUserId,
        packageId: SCREENING_PACKAGE_ID,
        provider: "mpesa",
        phone: "+254700000000",
      });

      expect(result.status).toBe("pending");
      expect(result.candidate_id).toBe(CANDIDATE_PROFILE_ID);
      expect(result.package_id).toBe(SCREENING_PACKAGE_ID);
      expect(result.amount_cents).toBe(50000);
    });

    it("throws not_found when candidate profile missing", async () => {
      const seed = candidatePrincipal();
      setupAuth(seed);
      setupPool(pool, seed);
      pool.when("FROM candidate_profiles WHERE user_id", () => []);

      await expect(
        screeningPaymentsService.initiate({
          candidateUserId: seed.clerkUserId,
          packageId: SCREENING_PACKAGE_ID,
          provider: "mpesa",
          phone: null,
        }),
      ).rejects.toMatchObject({ code: "not_found" });
    });

    it("throws not_found when package missing", async () => {
      const seed = candidatePrincipal();
      setupAuth(seed);
      setupPool(pool, seed);
      seedCandidateProfile(pool);
      pool.when("FROM packages WHERE id = $1", () => []);

      await expect(
        screeningPaymentsService.initiate({
          candidateUserId: seed.clerkUserId,
          packageId: SCREENING_PACKAGE_ID,
          provider: "mpesa",
          phone: null,
        }),
      ).rejects.toMatchObject({ code: "not_found" });
    });

    it("throws invalid_request when package is not candidate-screening type", async () => {
      const seed = candidatePrincipal();
      setupAuth(seed);
      setupPool(pool, seed);
      seedCandidateProfile(pool);
      seedEmployerPackage(pool);

      await expect(
        screeningPaymentsService.initiate({
          candidateUserId: seed.clerkUserId,
          packageId: "00000000-0000-1000-8000-0000000000p2",
          provider: "mpesa",
          phone: null,
        }),
      ).rejects.toMatchObject({ code: "invalid_request" });
    });

    it("uses package price_cents and currency for payment", async () => {
      const seed = candidatePrincipal();
      setupAuth(seed);
      setupPool(pool, seed);
      seedCandidateProfile(pool);
      seedScreeningPackage(pool);
      const payment = makeScreeningPayment();
      pool.when("INSERT INTO screening_payments", () => [payment]);

      await screeningPaymentsService.initiate({
        candidateUserId: seed.clerkUserId,
        packageId: SCREENING_PACKAGE_ID,
        provider: "paypal",
        phone: null,
      });

      const calls = pool.callsFor("INSERT INTO screening_payments");
      expect(calls).toHaveLength(1);
      expect(calls[0]).toEqual(
        expect.arrayContaining([
          CANDIDATE_PROFILE_ID,
          SCREENING_PACKAGE_ID,
          "paypal",
          expect.any(String),
          "pending",
          50000,
          "KES",
          null,
        ]),
      );
    });
  });

  describe("settle", () => {
    it("marks payment as paid when approved", async () => {
      pool.when("FROM screening_payments WHERE provider_ref", () => [makeScreeningPayment()]);
      const settled = makeScreeningPayment({ status: "paid", paid_at: new Date() });
      pool.when("UPDATE screening_payments SET status", () => [settled]);

      const result = await screeningPaymentsService.settle({
        providerRef: "ref-1",
        result: "approved",
      });

      expect(result?.status).toBe("paid");
      expect(result?.paid_at).not.toBeNull();
    });

    it("marks payment as failed when declined", async () => {
      pool.when("FROM screening_payments WHERE provider_ref", () => [makeScreeningPayment()]);
      const failed = makeScreeningPayment({ status: "failed" });
      pool.when("UPDATE screening_payments SET status", () => [failed]);

      const result = await screeningPaymentsService.settle({
        providerRef: "ref-1",
        result: "declined",
      });

      expect(result?.status).toBe("failed");
    });

    it("throws not_found when payment not found", async () => {
      pool.when("FROM screening_payments WHERE provider_ref", () => []);

      await expect(
        screeningPaymentsService.settle({ providerRef: "unknown", result: "approved" }),
      ).rejects.toMatchObject({ code: "not_found" });
    });

    it("returns existing payment without update when already settled (idempotent)", async () => {
      const paid = makeScreeningPayment({ status: "paid", paid_at: new Date() });
      pool.when("FROM screening_payments WHERE provider_ref", () => [paid]);

      const result = await screeningPaymentsService.settle({
        providerRef: "ref-1",
        result: "approved",
      });

      expect(result?.status).toBe("paid");
      const updateCalls = pool.callsFor("UPDATE screening_payments SET status");
      expect(updateCalls).toHaveLength(0);
    });

    it("returns existing payment without update when already failed (idempotent)", async () => {
      const failed = makeScreeningPayment({ status: "failed" });
      pool.when("FROM screening_payments WHERE provider_ref", () => [failed]);

      const result = await screeningPaymentsService.settle({
        providerRef: "ref-1",
        result: "approved",
      });

      expect(result?.status).toBe("failed");
    });
  });

  describe("hasScreeningAccess", () => {
    it("returns true when candidate has a paid screening payment", async () => {
      pool.when("FROM screening_payments WHERE candidate_id", () => [makeScreeningPayment({ status: "paid" })]);
      const result = await screeningPaymentsService.hasScreeningAccess(CANDIDATE_PROFILE_ID);
      expect(result).toBe(true);
    });

    it("returns false when candidate has no paid screening payment", async () => {
      pool.when("FROM screening_payments WHERE candidate_id", () => []);
      const result = await screeningPaymentsService.hasScreeningAccess(CANDIDATE_PROFILE_ID);
      expect(result).toBe(false);
    });
  });

  describe("checkAccess", () => {
    it("returns allowed=true when candidate has paid screening", async () => {
      const seed = candidatePrincipal();
      setupAuth(seed);
      setupPool(pool, seed);
      seedCandidateProfile(pool);
      pool.when("FROM screening_payments WHERE candidate_id", () => [makeScreeningPayment({ status: "paid" })]);

      const result = await screeningPaymentsService.checkAccess(seed.clerkUserId);
      expect(result.allowed).toBe(true);
      expect(result.payment).not.toBeNull();
    });

    it("returns allowed=false when candidate has no paid screening", async () => {
      const seed = candidatePrincipal();
      setupAuth(seed);
      setupPool(pool, seed);
      seedCandidateProfile(pool);
      pool.when("FROM screening_payments WHERE candidate_id", () => []);

      const result = await screeningPaymentsService.checkAccess(seed.clerkUserId);
      expect(result.allowed).toBe(false);
      expect(result.payment).toBeNull();
    });

    it("throws not_found when candidate profile missing", async () => {
      const seed = candidatePrincipal();
      setupAuth(seed);
      setupPool(pool, seed);
      pool.when("FROM candidate_profiles WHERE user_id", () => []);

      await expect(
        screeningPaymentsService.checkAccess(seed.clerkUserId),
      ).rejects.toMatchObject({ code: "not_found" });
    });
  });
});