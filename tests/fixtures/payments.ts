import type { PaymentRow } from "@/lib/server/repositories/payments.repository";
import type { PackageRow } from "@/lib/server/repositories/packages.repository";
import type { EntitlementRow } from "@/lib/server/repositories/entitlements.repository";

export const PACKAGE_ID = "00000000-0000-1000-8000-0000000000p1";
export const EMPLOYER_ID = "00000000-0000-1000-8000-0000000000a1";
export const OTHER_EMPLOYER_ID = "00000000-0000-1000-8000-0000000000a2";
export const PAYMENT_ID = "00000000-0000-1000-8000-0000000000p2";
export const ENTITLEMENT_ID = "00000000-0000-1000-8000-0000000000e1";

export function packageFixture(overrides: Partial<PackageRow> = {}): PackageRow {
  return {
    id: PACKAGE_ID,
    name: "Starter",
    description: "Starter employer package",
    price_cents: 5000,
    currency: "KES",
    access_duration_days: 30,
    contact_unlock_limit: 5,
    permitted_features: ["contact_unlock"],
    package_type: "employer",
    active: true,
    created_at: new Date("2025-01-01T00:00:00Z"),
    updated_at: new Date("2025-01-01T00:00:00Z"),
    deleted_at: null,
    ...overrides,
  };
}

export function pendingPaymentFixture(overrides: Partial<PaymentRow> = {}): PaymentRow {
  return {
    id: PAYMENT_ID,
    employer_id: EMPLOYER_ID,
    package_id: PACKAGE_ID,
    provider: "mpesa",
    provider_ref: "checkout-req-123",
    status: "pending",
    amount_cents: 5000,
    currency: "KES",
    phone: "0700123456",
    paid_at: null,
    created_at: new Date("2025-06-01T10:00:00Z"),
    updated_at: new Date("2025-06-01T10:00:00Z"),
    ...overrides,
  };
}

export function settledPaymentFixture(overrides: Partial<PaymentRow> = {}): PaymentRow {
  return {
    ...pendingPaymentFixture(),
    status: "paid",
    paid_at: new Date("2025-06-01T10:05:00Z"),
    ...overrides,
  };
}

export function failedPaymentFixture(overrides: Partial<PaymentRow> = {}): PaymentRow {
  return {
    ...pendingPaymentFixture(),
    status: "failed",
    paid_at: new Date("2025-06-01T10:05:00Z"),
    ...overrides,
  };
}

export function activeEntitlementFixture(overrides: Partial<EntitlementRow> = {}): EntitlementRow {
  return {
    id: ENTITLEMENT_ID,
    employer_id: EMPLOYER_ID,
    package_id: PACKAGE_ID,
    payment_id: PAYMENT_ID,
    amount_cents: 5000,
    currency: "KES",
    status: "active",
    unlocks_used: 0,
    unlock_limit: 5,
    starts_at: new Date(),
    expires_at: new Date(Date.now() + 30 * 86400000),
    created_at: new Date(),
    updated_at: new Date(),
    ...overrides,
  };
}