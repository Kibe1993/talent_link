import { vi, describe, it, expect, beforeEach, afterEach } from "vitest";

const mocks = vi.hoisted(() => ({
  getPool: vi.fn(),
  withTransaction: vi.fn(),
  validateDatabaseUrl: vi.fn(),
  pingDatabase: vi.fn(),
  capturePayPalOrder: vi.fn(),
  findByProviderRef: vi.fn(),
  settlePayment: vi.fn(),
  applyProviderResult: vi.fn(),
  redirect: vi.fn(),
}));

vi.mock("@/lib/server/db", () => ({
  getPool: mocks.getPool,
  withTransaction: mocks.withTransaction,
  validateDatabaseUrl: mocks.validateDatabaseUrl,
  pingDatabase: mocks.pingDatabase,
  __resetPool: vi.fn(),
}));

vi.mock("@/lib/marketplace/providers", () => ({
  capturePayPalOrder: mocks.capturePayPalOrder,
}));

vi.mock("@/lib/server/repositories/payments.repository", () => ({
  paymentsRepository: {
    findByProviderRef: mocks.findByProviderRef,
  },
}));

vi.mock("@/lib/server/services/settlement.service", () => ({
  settlementService: {
    settlePayment: mocks.settlePayment,
  },
}));

vi.mock("@/lib/marketplace/store", () => ({
  marketplace: {
    applyProviderResult: mocks.applyProviderResult,
  },
}));

vi.mock("next/navigation", () => ({
  redirect: mocks.redirect,
}));

import PayPalReturnPage from "@/app/checkout/paypal/return/page";
import {
  pendingPaymentFixture,
  settledPaymentFixture,
  activeEntitlementFixture,
  PAYMENT_ID,
  PACKAGE_ID,
  EMPLOYER_ID,
} from "@/tests/fixtures/payments";

function searchParams(token: string): Promise<Record<string, string | string[] | undefined>> {
  return Promise.resolve({ token });
}

describe("PayPalReturnPage — capture", () => {
  beforeEach(() => {
    mocks.redirect.mockImplementation((path: string) => {
      throw { __redirect: path };
    });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  async function captureRedirect(token: string): Promise<string> {
    try {
      await PayPalReturnPage({ searchParams: searchParams(token) });
      return "";
    } catch (err) {
      if (err && typeof err === "object" && "__redirect" in err) {
        return (err as { __redirect: string }).__redirect;
      }
      throw err;
    }
  }

  it("capture approved → settlement → redirect to dashboard", async () => {
    const payment = pendingPaymentFixture({ provider_ref: "paypal-order-1", provider: "paypal" });
    const settled = settledPaymentFixture({ provider_ref: "paypal-order-1", provider: "paypal" });
    const entitlement = activeEntitlementFixture();

    mocks.capturePayPalOrder.mockResolvedValue("approved");
    mocks.findByProviderRef.mockResolvedValue(payment);
    mocks.settlePayment.mockResolvedValue({ ok: true, payment: settled, entitlement });

    const dest = await captureRedirect("paypal-order-1");

    expect(dest).toBe("/employer/dashboard");
    expect(mocks.settlePayment).toHaveBeenCalledWith({
      paymentId: PAYMENT_ID,
      provider: "paypal",
      result: "approved",
      packageId: PACKAGE_ID,
      employerId: EMPLOYER_ID,
      amountCents: 5000,
      currency: "KES",
      providerRef: "paypal-order-1",
    });
  });

  it("capture declined → redirect to pricing with declined error", async () => {
    const payment = pendingPaymentFixture({ provider_ref: "paypal-order-2", provider: "paypal" });

    mocks.capturePayPalOrder.mockResolvedValue("declined");
    mocks.findByProviderRef.mockResolvedValue(payment);
    mocks.settlePayment.mockResolvedValue({
      ok: true,
      payment: { ...payment, status: "failed" },
      entitlement: null,
    });

    const dest = await captureRedirect("paypal-order-2");

    expect(dest).toContain("/pricing");
    expect(dest).toContain("declined");
    expect(mocks.settlePayment).toHaveBeenCalledWith(
      expect.objectContaining({ result: "declined" }),
    );
  });

  it("retried capture for same order → idempotent (settlementService handles)", async () => {
    const payment = pendingPaymentFixture({ provider_ref: "paypal-order-3", provider: "paypal" });
    const settled = settledPaymentFixture({ provider_ref: "paypal-order-3", provider: "paypal" });
    const entitlement = activeEntitlementFixture();

    mocks.capturePayPalOrder.mockResolvedValue("approved");
    mocks.findByProviderRef.mockResolvedValue(payment);
    mocks.settlePayment.mockResolvedValue({ ok: true, payment: settled, entitlement });

    await captureRedirect("paypal-order-3");
    await captureRedirect("paypal-order-3");

    expect(mocks.settlePayment).toHaveBeenCalledTimes(2);
  });

  it("payment not in Supabase → file store fallback", async () => {
    mocks.capturePayPalOrder.mockResolvedValue("approved");
    mocks.findByProviderRef.mockResolvedValue(null);
    mocks.applyProviderResult.mockResolvedValue({ ok: true });

    const dest = await captureRedirect("paypal-order-fs");

    expect(dest).toContain("/pricing");
    expect(dest).toContain("subscribed=1");
    expect(mocks.applyProviderResult).toHaveBeenCalledWith("paypal-order-fs", "approved");
    expect(mocks.settlePayment).not.toHaveBeenCalled();
  });

  it("missing token param → redirect to pricing with provider error", async () => {
    const dest = await captureRedirect("");
    expect(dest).toBe("/pricing?error=provider");
  });

  it("settlement validation failure (amount_mismatch) → redirect to pricing", async () => {
    const payment = pendingPaymentFixture({ provider_ref: "paypal-order-4", provider: "paypal" });

    mocks.capturePayPalOrder.mockResolvedValue("approved");
    mocks.findByProviderRef.mockResolvedValue(payment);
    mocks.settlePayment.mockResolvedValue({ ok: false, code: "amount_mismatch" });

    const dest = await captureRedirect("paypal-order-4");

    expect(dest).toContain("amount_mismatch");
  });

  it("capture failure → file store fallback throws → error propagates", async () => {
    mocks.capturePayPalOrder.mockRejectedValue(new Error("PayPal API down"));

    await expect(captureRedirect("paypal-order-5")).rejects.toThrow("PayPal API down");
  });
});