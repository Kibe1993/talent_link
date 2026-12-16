import { vi, describe, it, expect, beforeEach, afterEach } from "vitest";

const mocks = vi.hoisted(() => ({
  getPool: vi.fn(),
  withTransaction: vi.fn(),
  validateDatabaseUrl: vi.fn(),
  pingDatabase: vi.fn(),
  rateLimit: vi.fn(),
  findByProviderRef: vi.fn(),
  settlePayment: vi.fn(),
  applyProviderResult: vi.fn(),
  publicationFindByProviderRef: vi.fn(),
  publicationSettle: vi.fn(),
  registrationFindByProviderRef: vi.fn(),
  registrationSettle: vi.fn(),
}));

vi.mock("@/lib/server/db", () => ({
  getPool: mocks.getPool,
  withTransaction: mocks.withTransaction,
  validateDatabaseUrl: mocks.validateDatabaseUrl,
  pingDatabase: mocks.pingDatabase,
  __resetPool: vi.fn(),
}));

vi.mock("@/lib/server/rate-limit", () => ({
  rateLimit: mocks.rateLimit,
  WEBHOOK_RATE_LIMIT: 60,
}));

vi.mock("@/lib/server/repositories/payments.repository", () => ({
  paymentsRepository: {
    findByProviderRef: mocks.findByProviderRef,
  },
}));

vi.mock("@/lib/server/repositories/publication-payments.repository", () => ({
  publicationPaymentsRepository: {
    findByProviderRef: mocks.publicationFindByProviderRef,
  },
}));

vi.mock("@/lib/server/services/publication-payments.service", () => ({
  publicationPaymentsService: {
    settle: mocks.publicationSettle,
  },
}));

vi.mock("@/lib/server/repositories/registration-payments.repository", () => ({
  registrationPaymentsRepository: {
    findByProviderRef: mocks.registrationFindByProviderRef,
  },
}));

vi.mock("@/lib/server/services/registration-payments.service", () => ({
  registrationPaymentsService: {
    settle: mocks.registrationSettle,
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

import { POST as mpesaPOST } from "@/app/api/payments/mpesa/route";
import {
  pendingPaymentFixture,
  settledPaymentFixture,
  activeEntitlementFixture,
  PAYMENT_ID,
  PACKAGE_ID,
  EMPLOYER_ID,
} from "@/tests/fixtures/payments";

const ORIG_SECRET = process.env.MPESA_WEBHOOK_SECRET;

function mpesaRequest(checkoutRequestId: string, resultCode: number): Request {
  return new Request("http://localhost:3000/api/payments/mpesa", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      authorization: "Bearer test-webhook-secret",
    },
    body: JSON.stringify({
      Body: {
        stkCallback: { CheckoutRequestID: checkoutRequestId, ResultCode: resultCode },
      },
    }),
  });
}

describe("POST /api/payments/mpesa — settlement delegation", () => {
  beforeEach(() => {
    process.env.MPESA_WEBHOOK_SECRET = "test-webhook-secret";
    mocks.rateLimit.mockResolvedValue({ allowed: true, retryAfter: 0 });
  });

  afterEach(() => {
    if (ORIG_SECRET === undefined) delete process.env.MPESA_WEBHOOK_SECRET;
    else process.env.MPESA_WEBHOOK_SECRET = ORIG_SECRET;
    vi.clearAllMocks();
  });

  it("delegates to settlementService.settlePayment when payment found in Supabase (approved)", async () => {
    const payment = pendingPaymentFixture({ provider_ref: "checkout-req-123" });
    const settled = settledPaymentFixture({ provider_ref: "checkout-req-123" });
    const entitlement = activeEntitlementFixture();

    mocks.findByProviderRef.mockResolvedValue(payment);
    mocks.settlePayment.mockResolvedValue({ ok: true, payment: settled, entitlement });

    const res = await mpesaPOST(mpesaRequest("checkout-req-123", 0));

    expect(res.status).toBe(200);
    expect(mocks.settlePayment).toHaveBeenCalledWith({
      paymentId: PAYMENT_ID,
      provider: "mpesa",
      result: "approved",
      packageId: PACKAGE_ID,
      employerId: EMPLOYER_ID,
      amountCents: 5000,
      currency: "KES",
      providerRef: "checkout-req-123",
    });
    expect(mocks.applyProviderResult).not.toHaveBeenCalled();
  });

  it("delegates to settlementService.settlePayment when payment found in Supabase (declined)", async () => {
    const payment = pendingPaymentFixture({ provider_ref: "checkout-req-456" });

    mocks.findByProviderRef.mockResolvedValue(payment);
    mocks.settlePayment.mockResolvedValue({ ok: true, payment: { ...payment, status: "failed" }, entitlement: null });

    const res = await mpesaPOST(mpesaRequest("checkout-req-456", 1));

    expect(res.status).toBe(200);
    expect(mocks.settlePayment).toHaveBeenCalledWith(
      expect.objectContaining({ result: "declined" }),
    );
  });

  it("duplicate callback (same CheckoutRequestID) → settlementService handles idempotency", async () => {
    const payment = pendingPaymentFixture({ provider_ref: "checkout-req-dup" });
    const settled = settledPaymentFixture({ provider_ref: "checkout-req-dup" });
    const entitlement = activeEntitlementFixture();

    mocks.findByProviderRef.mockResolvedValue(payment);
    mocks.settlePayment.mockResolvedValue({ ok: true, payment: settled, entitlement });

    await mpesaPOST(mpesaRequest("checkout-req-dup", 0));
    await mpesaPOST(mpesaRequest("checkout-req-dup", 0));

    expect(mocks.settlePayment).toHaveBeenCalledTimes(2);
  });

  it("falls back to file store when payment not in Supabase", async () => {
    mocks.findByProviderRef.mockResolvedValue(null);
    mocks.applyProviderResult.mockResolvedValue({ ok: true, payment: { id: "fs-1" } });

    const res = await mpesaPOST(mpesaRequest("checkout-req-fs", 0));

    expect(res.status).toBe(200);
    expect(mocks.applyProviderResult).toHaveBeenCalledWith("checkout-req-fs", "approved");
    expect(mocks.settlePayment).not.toHaveBeenCalled();
  });

  it("preserves bearer-secret verification — rejects missing auth header", async () => {
    const req = new Request("http://localhost:3000/api/payments/mpesa", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ Body: { stkCallback: { CheckoutRequestID: "x", ResultCode: 0 } } }),
    });

    const res = await mpesaPOST(req);
    expect(res.status).toBe(401);
  });

  it("preserves bearer-secret verification — rejects wrong token", async () => {
    const req = new Request("http://localhost:3000/api/payments/mpesa", {
      method: "POST",
      headers: { "Content-Type": "application/json", authorization: "Bearer wrong-token" },
      body: JSON.stringify({ Body: { stkCallback: { CheckoutRequestID: "x", ResultCode: 0 } } }),
    });

    const res = await mpesaPOST(req);
    expect(res.status).toBe(401);
  });

  it("returns 503 when MPESA_WEBHOOK_SECRET not configured", async () => {
    delete process.env.MPESA_WEBHOOK_SECRET;

    const res = await mpesaPOST(mpesaRequest("x", 0));
    expect(res.status).toBe(503);
  });

  it("returns 429 when rate limit exceeded", async () => {
    mocks.rateLimit.mockResolvedValue({ allowed: false, retryAfter: 60 });

    const res = await mpesaPOST(mpesaRequest("x", 0));
    expect(res.status).toBe(429);
  });

  it("handles settlementService validation failure gracefully", async () => {
    const payment = pendingPaymentFixture({ provider_ref: "checkout-req-val" });

    mocks.findByProviderRef.mockResolvedValue(payment);
    mocks.settlePayment.mockResolvedValue({ ok: false, code: "amount_mismatch" });

    const res = await mpesaPOST(mpesaRequest("checkout-req-val", 0));

    expect(res.status).toBe(200);
    expect(mocks.settlePayment).toHaveBeenCalled();
  });
});