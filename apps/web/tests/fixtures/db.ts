import { createFakePool, type FakePool } from "@/tests/helpers/mock-pool";
import {
  packageFixture,
  pendingPaymentFixture,
  settledPaymentFixture,
  activeEntitlementFixture,
  type PACKAGE_ID,
  type EMPLOYER_ID,
  type PAYMENT_ID,
  type ENTITLEMENT_ID,
} from "./payments";

export interface SettlementTestDb {
  pool: FakePool;
  pkg: ReturnType<typeof packageFixture>;
  pendingPayment: ReturnType<typeof pendingPaymentFixture>;
  settledPayment: ReturnType<typeof settledPaymentFixture>;
  entitlement: ReturnType<typeof activeEntitlementFixture>;
  reset(): void;
}

export function createSettlementTestDb(): SettlementTestDb {
  const pool = createFakePool();
  const pkg = packageFixture();
  const pendingPayment = pendingPaymentFixture();
  const settledPayment = settledPaymentFixture();
  const entitlement = activeEntitlementFixture();

  seedSettlementData(pool, pkg, pendingPayment, settledPayment, entitlement);

  return {
    pool,
    pkg,
    pendingPayment,
    settledPayment,
    entitlement,
    reset() {
      pool.reset();
      seedSettlementData(pool, pkg, pendingPayment, settledPayment, entitlement);
    },
  };
}

function seedSettlementData(
  pool: FakePool,
  pkg: ReturnType<typeof packageFixture>,
  pendingPayment: ReturnType<typeof pendingPaymentFixture>,
  settledPayment: ReturnType<typeof settledPaymentFixture>,
  entitlement: ReturnType<typeof activeEntitlementFixture>,
): void {
  pool.when("FROM packages WHERE id", () => [pkg]);
  pool.when("FROM payments WHERE id = $1", () => [pendingPayment]);
  pool.when("UPDATE payments SET status", () => [settledPayment]);
  pool.when("INSERT INTO entitlements", () => [entitlement]);
  pool.when(
    /SELECT id, employer_id, unlock_limit, unlocks_used, expires_at\s+FROM entitlements/i,
    () => [entitlement],
  );
}

export { PACKAGE_ID, EMPLOYER_ID, PAYMENT_ID, ENTITLEMENT_ID };