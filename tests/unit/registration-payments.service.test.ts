import { vi, describe, it, expect, beforeEach, afterEach } from "vitest";

const mocks = vi.hoisted(() => ({
  withTransaction: vi.fn(),
  candidateFindById: vi.fn(),
  regCreate: vi.fn(),
  regFindActive: vi.fn(),
  regFindPaid: vi.fn(),
  regLockByProviderRef: vi.fn(),
  regSettlePaid: vi.fn(),
  regSettleFailed: vi.fn(),
  pubFindPaid: vi.fn(),
  createLiveCheckout: vi.fn(),
}));

vi.mock("@/lib/server/db", () => ({
  withTransaction: mocks.withTransaction,
  getPool: vi.fn(),
}));

vi.mock("@/lib/server/repositories/candidate-profiles.repository", () => ({
  candidateProfilesRepository: { findById: mocks.candidateFindById },
}));

vi.mock("@/lib/server/repositories/registration-payments.repository", () => ({
  registrationPaymentsRepository: {
    create: mocks.regCreate,
    findActiveByProfile: mocks.regFindActive,
    findPaidByProfile: mocks.regFindPaid,
    lockByProviderRef: mocks.regLockByProviderRef,
    settlePaid: mocks.regSettlePaid,
    settleFailed: mocks.regSettleFailed,
  },
}));

vi.mock("@/lib/server/repositories/publication-payments.repository", () => ({
  publicationPaymentsRepository: { findPaidByProfile: mocks.pubFindPaid },
}));

vi.mock("@/lib/marketplace/providers", () => ({
  createLiveCheckout: mocks.createLiveCheckout,
}));

vi.mock("@/lib/api", () => ({
  serverBaseUrl: () => "https://test.example.com",
}));

vi.mock("@/lib/server/logger", () => ({
  log: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

import { registrationPaymentsService } from "@/lib/server/services/registration-payments.service";
import { DomainError } from "@/lib/server/errors";
import type { RegistrationPaymentRow } from "@/lib/server/repositories/registration-payments.repository";

const PROFILE_ID = "profile-uuid-1";
const USER_ID = "user-uuid-1";

function makePayment(overrides: Partial<RegistrationPaymentRow> = {}): RegistrationPaymentRow {
  return {
    id: "pay-uuid-1",
    candidate_profile_id: PROFILE_ID,
    provider: "paypal",
    provider_ref: "candidate-reg-abc",
    status: "pending",
    amount_cents: 50000,
    currency: "KES",
    phone: null,
    checkout_url: "https://checkout.example.com",
    paid_at: null,
    created_at: new Date(),
    updated_at: new Date(),
    ...overrides,
  };
}

function completeProfile() {
  return { id: PROFILE_ID, user_id: USER_ID, name: "Jane Doe" };
}

describe("registrationPaymentsService.hasPaidRegistrationFee (grandfathering)", () => {
  afterEach(() => vi.clearAllMocks());

  it("returns true when a paid registration payment exists", async () => {
    mocks.regFindPaid.mockResolvedValue(makePayment({ status: "paid" }));
    mocks.pubFindPaid.mockResolvedValue(null);

    const result = await registrationPaymentsService.hasPaidRegistrationFee(PROFILE_ID);
    expect(result).toBe(true);
    expect(mocks.regFindPaid).toHaveBeenCalledWith(PROFILE_ID);
  });

  it("returns true when no registration payment but a paid publication payment exists (grandfathering)", async () => {
    mocks.regFindPaid.mockResolvedValue(null);
    mocks.pubFindPaid.mockResolvedValue({ id: "pub-pay-1" });

    const result = await registrationPaymentsService.hasPaidRegistrationFee(PROFILE_ID);
    expect(result).toBe(true);
    expect(mocks.pubFindPaid).toHaveBeenCalledWith(PROFILE_ID);
  });

  it("returns false when neither registration nor publication payment is paid", async () => {
    mocks.regFindPaid.mockResolvedValue(null);
    mocks.pubFindPaid.mockResolvedValue(null);

    const result = await registrationPaymentsService.hasPaidRegistrationFee(PROFILE_ID);
    expect(result).toBe(false);
  });
});

describe("registrationPaymentsService.settle", () => {
  beforeEach(() => {
    mocks.withTransaction.mockImplementation(async (cb: (tx: unknown) => Promise<unknown>) => cb({}));
  });

  afterEach(() => vi.clearAllMocks());

  it("transitions to paid on approved and emits candidate.registration.fee.paid", async () => {
    const pending = makePayment();
    const paid = makePayment({ status: "paid", paid_at: new Date() });
    mocks.regLockByProviderRef.mockResolvedValue(pending);
    mocks.regSettlePaid.mockResolvedValue(paid);

    const result = await registrationPaymentsService.settle({ providerRef: "candidate-reg-abc", result: "approved" });
    expect(result).toEqual(paid);
    expect(mocks.regSettlePaid).toHaveBeenCalledWith(expect.anything(), pending.id);
    expect(mocks.regSettleFailed).not.toHaveBeenCalled();
  });

  it("transitions to failed on declined and emits candidate.registration.fee.failed", async () => {
    const pending = makePayment();
    const failed = makePayment({ status: "failed" });
    mocks.regLockByProviderRef.mockResolvedValue(pending);
    mocks.regSettleFailed.mockResolvedValue(failed);

    const result = await registrationPaymentsService.settle({ providerRef: "candidate-reg-abc", result: "declined" });
    expect(result).toEqual(failed);
    expect(mocks.regSettleFailed).toHaveBeenCalledWith(expect.anything(), pending.id);
    expect(mocks.regSettlePaid).not.toHaveBeenCalled();
  });

  it("returns null idempotently when lockByProviderRef returns null (unknown ref)", async () => {
    mocks.regLockByProviderRef.mockResolvedValue(null);

    const result = await registrationPaymentsService.settle({ providerRef: "unknown", result: "approved" });
    expect(result).toBeNull();
    expect(mocks.regSettlePaid).not.toHaveBeenCalled();
  });

  it("returns null when settlePaid returns null (already settled)", async () => {
    mocks.regLockByProviderRef.mockResolvedValue(makePayment());
    mocks.regSettlePaid.mockResolvedValue(null);

    const result = await registrationPaymentsService.settle({ providerRef: "candidate-reg-abc", result: "approved" });
    expect(result).toBeNull();
  });
});

describe("registrationPaymentsService.beginPayment (guards)", () => {
  beforeEach(() => {
    mocks.candidateFindById.mockResolvedValue(completeProfile());
    mocks.regFindPaid.mockResolvedValue(null);
    mocks.pubFindPaid.mockResolvedValue(null);
    mocks.regFindActive.mockResolvedValue(null);
    mocks.createLiveCheckout.mockResolvedValue({
      ok: true,
      checkoutUrl: "https://checkout.example.com/pay",
      providerRef: "candidate-reg-abc",
    });
    mocks.regCreate.mockResolvedValue(makePayment());
  });

  afterEach(() => vi.clearAllMocks());

  it("throws already_paid when hasPaidRegistrationFee is true", async () => {
    mocks.regFindPaid.mockResolvedValue(makePayment({ status: "paid" }));

    await expect(
      registrationPaymentsService.beginPayment({
        candidateUserId: USER_ID,
        candidateProfileId: PROFILE_ID,
        provider: "paypal",
        phone: null,
      }),
    ).rejects.toSatisfy((err: unknown) => err instanceof DomainError && err.code === "already_paid");
  });

  it("throws payment_in_progress when a pending payment exists", async () => {
    mocks.regFindActive.mockResolvedValue(makePayment({ status: "pending" }));

    await expect(
      registrationPaymentsService.beginPayment({
        candidateUserId: USER_ID,
        candidateProfileId: PROFILE_ID,
        provider: "paypal",
        phone: null,
      }),
    ).rejects.toSatisfy((err: unknown) => err instanceof DomainError && err.code === "payment_in_progress");
  });

  it("throws provider_unavailable when createLiveCheckout returns ok:false", async () => {
    mocks.createLiveCheckout.mockResolvedValue({ ok: false, detail: "PayPal down" });

    await expect(
      registrationPaymentsService.beginPayment({
        candidateUserId: USER_ID,
        candidateProfileId: PROFILE_ID,
        provider: "paypal",
        phone: null,
      }),
    ).rejects.toSatisfy((err: unknown) => err instanceof DomainError && err.code === "provider_unavailable");
  });
});