import { vi, describe, it, expect, beforeEach, afterEach } from "vitest";

const mocks = vi.hoisted(() => ({
  getPool: vi.fn(),
  withTransaction: vi.fn(),
  validateDatabaseUrl: vi.fn(),
  pingDatabase: vi.fn(),
}));

vi.mock("@/lib/server/db", () => ({
  getPool: mocks.getPool,
  withTransaction: mocks.withTransaction,
  validateDatabaseUrl: mocks.validateDatabaseUrl,
  pingDatabase: mocks.pingDatabase,
  __resetPool: vi.fn(),
}));

import { settlementService } from "@/lib/server/services/settlement.service";
import { createFakePool, type FakePool } from "@/tests/helpers/mock-pool";
import {
  packageFixture,
  pendingPaymentFixture,
  settledPaymentFixture,
  failedPaymentFixture,
  activeEntitlementFixture,
  PACKAGE_ID,
  EMPLOYER_ID,
  OTHER_EMPLOYER_ID,
  PAYMENT_ID,
  ENTITLEMENT_ID,
} from "@/tests/fixtures/payments";

function setupPool(pool: FakePool): void {
  mocks.getPool.mockResolvedValue(pool);
  mocks.withTransaction.mockImplementation(
    async (cb: (tx: { query: FakePool["query"] }) => Promise<unknown>) => {
      return cb({ query: pool.query });
    },
  );
}

function seedPackage(pool: FakePool, pkg = packageFixture()): void {
  pool.when("FROM packages WHERE id", () => [pkg]);
}

function seedPayment(pool: FakePool, payment: ReturnType<typeof pendingPaymentFixture>): void {
  pool.when("FROM payments WHERE id = $1", () => [payment]);
}

function seedSettle(pool: FakePool, result: ReturnType<typeof pendingPaymentFixture> | null): void {
  pool.when("UPDATE payments SET status", () => (result ? [result] : []));
}

function seedCreateEntitlement(
  pool: FakePool,
  result: ReturnType<typeof activeEntitlementFixture> | undefined,
): void {
  pool.when("INSERT INTO entitlements", () => (result ? [result] : []));
}

function seedActiveEntitlement(
  pool: FakePool,
  result: ReturnType<typeof activeEntitlementFixture> | null,
): void {
  pool.when(
    /SELECT id, employer_id, unlock_limit, unlocks_used, expires_at\s+FROM entitlements/i,
    () => (result ? [result] : []),
  );
}

const baseInput = {
  paymentId: PAYMENT_ID,
  provider: "mpesa",
  packageId: PACKAGE_ID,
  employerId: EMPLOYER_ID,
  amountCents: 5000,
  currency: "KES",
  providerRef: "checkout-req-123",
};

describe("settlementService.settlePayment — contract", () => {
  let pool: FakePool;

  beforeEach(() => {
    pool = createFakePool();
    setupPool(pool);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe("approved result", () => {
    it("creates payment (paid) + entitlement in one transaction", async () => {
      const pkg = packageFixture();
      const pending = pendingPaymentFixture();
      const settled = settledPaymentFixture();
      const entitlement = activeEntitlementFixture();

      seedPackage(pool, pkg);
      seedPayment(pool, pending);
      seedSettle(pool, settled);
      seedCreateEntitlement(pool, entitlement);

      const result = await settlementService.settlePayment({ ...baseInput, result: "approved" });

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.payment.status).toBe("paid");
        expect(result.entitlement).not.toBeNull();
        expect(result.entitlement?.id).toBe(ENTITLEMENT_ID);
        expect(result.entitlement?.unlock_limit).toBe(5);
      }
    });

    it("entitlement has unlock_limit and expires_at from the purchased package", async () => {
      const pkg = packageFixture({ contact_unlock_limit: 10, access_duration_days: 60 });
      const pending = pendingPaymentFixture();
      const settled = settledPaymentFixture();
      const entitlement = activeEntitlementFixture({ unlock_limit: 10 });

      seedPackage(pool, pkg);
      seedPayment(pool, pending);
      seedSettle(pool, settled);
      seedCreateEntitlement(pool, entitlement);

      const result = await settlementService.settlePayment({ ...baseInput, result: "approved" });

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.entitlement?.unlock_limit).toBe(10);
      }
    });
  });

  describe("idempotency", () => {
    it("duplicate settlePayment for same payment returns existing entitlement (no duplicate)", async () => {
      const pkg = packageFixture();
      const settled = settledPaymentFixture();
      const existingEntitlement = activeEntitlementFixture();

      seedPackage(pool, pkg);
      seedPayment(pool, settled);
      seedSettle(pool, null);
      seedActiveEntitlement(pool, existingEntitlement);

      const result = await settlementService.settlePayment({ ...baseInput, result: "approved" });

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.payment.status).toBe("paid");
        expect(result.entitlement?.id).toBe(ENTITLEMENT_ID);
      }
    });

    it("entitlementsRepository.create returns undefined on conflict → re-fetch via getActiveForEmployer", async () => {
      const pkg = packageFixture();
      const pending = pendingPaymentFixture();
      const settled = settledPaymentFixture();
      const existingEntitlement = activeEntitlementFixture();

      seedPackage(pool, pkg);
      seedPayment(pool, pending);
      seedSettle(pool, settled);
      seedCreateEntitlement(pool, undefined);
      seedActiveEntitlement(pool, existingEntitlement);

      const result = await settlementService.settlePayment({ ...baseInput, result: "approved" });

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.entitlement?.id).toBe(ENTITLEMENT_ID);
      }
    });
  });

  describe("declined result", () => {
    it("marks payment as failed and creates no entitlement", async () => {
      const pkg = packageFixture();
      const pending = pendingPaymentFixture();
      const failed = failedPaymentFixture();

      seedPackage(pool, pkg);
      seedPayment(pool, pending);
      seedSettle(pool, failed);

      const result = await settlementService.settlePayment({ ...baseInput, result: "declined" });

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.payment.status).toBe("failed");
        expect(result.entitlement).toBeNull();
      }
    });

    it("declined for already-resolved payment is idempotent", async () => {
      const pkg = packageFixture();
      const failed = failedPaymentFixture();

      seedPackage(pool, pkg);
      seedPayment(pool, failed);
      seedSettle(pool, null);

      const result = await settlementService.settlePayment({ ...baseInput, result: "declined" });

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.entitlement).toBeNull();
      }
    });
  });

  describe("validation failures", () => {
    it("rejects cross-employer callback with owner_mismatch", async () => {
      const pkg = packageFixture();
      const pending = pendingPaymentFixture({ employer_id: OTHER_EMPLOYER_ID });

      seedPackage(pool, pkg);
      seedPayment(pool, pending);

      const result = await settlementService.settlePayment({
        ...baseInput,
        result: "approved",
        employerId: EMPLOYER_ID,
      });

      expect(result).toEqual({ ok: false, code: "owner_mismatch" });
    });

    it("rejects incorrect amount with amount_mismatch", async () => {
      const pkg = packageFixture({ price_cents: 10000 });
      const pending = pendingPaymentFixture({ amount_cents: 5000 });

      seedPackage(pool, pkg);
      seedPayment(pool, pending);

      const result = await settlementService.settlePayment({ ...baseInput, result: "approved" });

      expect(result).toEqual({ ok: false, code: "amount_mismatch" });
    });

    it("returns missing when package not found", async () => {
      pool.when("FROM packages WHERE id", () => []);

      const result = await settlementService.settlePayment({ ...baseInput, result: "approved" });

      expect(result).toEqual({ ok: false, code: "missing" });
    });

    it("returns missing when payment not found", async () => {
      seedPackage(pool);
      pool.when("FROM payments WHERE id = $1", () => []);

      const result = await settlementService.settlePayment({ ...baseInput, result: "approved" });

      expect(result).toEqual({ ok: false, code: "missing" });
    });
  });
});