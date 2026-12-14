import { vi, describe, it, expect, beforeEach, afterEach } from "vitest";

const mocks = vi.hoisted(() => ({
  withTransaction: vi.fn(),
  candidateFindById: vi.fn(),
  listVideos: vi.fn(),
  paymentCreate: vi.fn(),
  findActivePending: vi.fn(),
  lockByProviderRef: vi.fn(),
  settlePaid: vi.fn(),
  settleFailed: vi.fn(),
  publishProfile: vi.fn(),
  packagesListByType: vi.fn(),
  createLiveCheckout: vi.fn(),
}));

vi.mock("@/lib/server/db", () => ({
  withTransaction: mocks.withTransaction,
  getPool: vi.fn(),
}));

vi.mock("@/lib/server/repositories/candidate-profiles.repository", () => ({
  candidateProfilesRepository: { findById: mocks.candidateFindById, listVideos: mocks.listVideos },
}));

vi.mock("@/lib/server/repositories/publication-payments.repository", () => ({
  publicationPaymentsRepository: {
    create: mocks.paymentCreate,
    findActivePendingByProfile: mocks.findActivePending,
    lockByProviderRef: mocks.lockByProviderRef,
    settlePaid: mocks.settlePaid,
    settleFailed: mocks.settleFailed,
    publishProfile: mocks.publishProfile,
  },
}));

vi.mock("@/lib/server/repositories/packages.repository", () => ({
  packagesRepository: { listByType: mocks.packagesListByType },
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

import { publicationPaymentsService } from "@/lib/server/services/publication-payments.service";
import { DomainError, ErrForbidden, ErrNotFound } from "@/lib/server/errors";
import type { PublicationPaymentRow } from "@/lib/server/repositories/publication-payments.repository";

const PROFILE_ID = "profile-uuid-1";
const USER_ID = "user-uuid-1";

function makePayment(overrides: Partial<PublicationPaymentRow> = {}): PublicationPaymentRow {
  return {
    id: "payment-uuid-1",
    candidate_profile_id: PROFILE_ID,
    package_id: null,
    provider: "paypal",
    provider_ref: "candidate-pub-abc",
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
  return {
    id: PROFILE_ID,
    user_id: USER_ID,
    name: "Jane Doe",
    headline: "Senior React Developer",
    bio: "Experienced frontend engineer with 8 years building accessible web applications.",
    phone: "+254712345678",
    skills: ["React", "TypeScript"],
  };
}

describe("publicationPaymentsService.initiate", () => {
  beforeEach(() => {
    mocks.candidateFindById.mockResolvedValue(completeProfile());
    mocks.listVideos.mockResolvedValue([{ id: "v1" }]);
    mocks.findActivePending.mockResolvedValue(null);
    mocks.packagesListByType.mockResolvedValue([{ id: "pkg-1" }]);
    mocks.createLiveCheckout.mockResolvedValue({
      ok: true,
      checkoutUrl: "https://checkout.example.com/pay",
      providerRef: "candidate-pub-abc",
    });
    mocks.paymentCreate.mockResolvedValue(makePayment());
  });

  afterEach(() => vi.clearAllMocks());

  it("creates a pending payment and returns the checkout URL when valid", async () => {
    const result = await publicationPaymentsService.initiate({
      candidateUserId: USER_ID,
      candidateProfileId: PROFILE_ID,
      provider: "paypal",
      phone: null,
    });

    expect(result.checkoutUrl).toBe("https://checkout.example.com/pay");
    expect(mocks.paymentCreate).toHaveBeenCalledTimes(1);
    expect(mocks.paymentCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        candidateProfileId: PROFILE_ID,
        provider: "paypal",
        amountCents: 50000,
        currency: "KES",
      }),
    );
  });

  it("throws payment_in_progress when a pending payment already exists", async () => {
    mocks.findActivePending.mockResolvedValue(makePayment());

    await expect(
      publicationPaymentsService.initiate({
        candidateUserId: USER_ID,
        candidateProfileId: PROFILE_ID,
        provider: "paypal",
        phone: null,
      }),
    ).rejects.toSatisfy((err: unknown) => err instanceof DomainError && err.code === "payment_in_progress");
  });

  it("throws video_required when the profile has no videos", async () => {
    mocks.listVideos.mockResolvedValue([]);

    await expect(
      publicationPaymentsService.initiate({
        candidateUserId: USER_ID,
        candidateProfileId: PROFILE_ID,
        provider: "paypal",
        phone: null,
      }),
    ).rejects.toSatisfy((err: unknown) => err instanceof DomainError && err.code === "video_required");
  });

  it("throws field_required when compulsory fields are missing", async () => {
    mocks.candidateFindById.mockResolvedValue({ ...completeProfile(), headline: "" });

    await expect(
      publicationPaymentsService.initiate({
        candidateUserId: USER_ID,
        candidateProfileId: PROFILE_ID,
        provider: "paypal",
        phone: null,
      }),
    ).rejects.toSatisfy((err: unknown) => err instanceof DomainError && err.code === "field_required");
  });

  it("throws not_found when the profile does not exist", async () => {
    mocks.candidateFindById.mockResolvedValue(null);

    await expect(
      publicationPaymentsService.initiate({
        candidateUserId: USER_ID,
        candidateProfileId: PROFILE_ID,
        provider: "paypal",
        phone: null,
      }),
    ).rejects.toBe(ErrNotFound);
  });

  it("throws forbidden when the profile belongs to another user", async () => {
    mocks.candidateFindById.mockResolvedValue({ ...completeProfile(), user_id: "other-user" });

    await expect(
      publicationPaymentsService.initiate({
        candidateUserId: USER_ID,
        candidateProfileId: PROFILE_ID,
        provider: "paypal",
        phone: null,
      }),
    ).rejects.toBe(ErrForbidden);
  });

  it("throws provider_unavailable when createLiveCheckout fails", async () => {
    mocks.createLiveCheckout.mockResolvedValue({ ok: false, detail: "PayPal down" });

    await expect(
      publicationPaymentsService.initiate({
        candidateUserId: USER_ID,
        candidateProfileId: PROFILE_ID,
        provider: "paypal",
        phone: null,
      }),
    ).rejects.toSatisfy((err: unknown) => err instanceof DomainError && err.code === "provider_unavailable");
  });
});

describe("publicationPaymentsService.settle", () => {
  beforeEach(() => {
    mocks.withTransaction.mockImplementation(async (cb: (tx: unknown) => Promise<unknown>) => cb({}));
  });

  afterEach(() => vi.clearAllMocks());

  it("transitions payment to paid and publishes the profile on approved", async () => {
    const pendingPayment = makePayment();
    const paidPayment = makePayment({ status: "paid", paid_at: new Date() });
    mocks.lockByProviderRef.mockResolvedValue(pendingPayment);
    mocks.settlePaid.mockResolvedValue(paidPayment);
    mocks.publishProfile.mockResolvedValue(undefined);

    const result = await publicationPaymentsService.settle({
      providerRef: "candidate-pub-abc",
      result: "approved",
    });

    expect(result).toEqual(paidPayment);
    expect(mocks.settlePaid).toHaveBeenCalledWith(expect.anything(), pendingPayment.id);
    expect(mocks.publishProfile).toHaveBeenCalledWith(expect.anything(), PROFILE_ID, pendingPayment.id);
    expect(mocks.settleFailed).not.toHaveBeenCalled();
  });

  it("transitions payment to failed on declined and does not publish", async () => {
    const pendingPayment = makePayment();
    const failedPayment = makePayment({ status: "failed" });
    mocks.lockByProviderRef.mockResolvedValue(pendingPayment);
    mocks.settleFailed.mockResolvedValue(failedPayment);

    const result = await publicationPaymentsService.settle({
      providerRef: "candidate-pub-abc",
      result: "declined",
    });

    expect(result).toEqual(failedPayment);
    expect(mocks.settleFailed).toHaveBeenCalledWith(expect.anything(), pendingPayment.id);
    expect(mocks.settlePaid).not.toHaveBeenCalled();
    expect(mocks.publishProfile).not.toHaveBeenCalled();
  });

  it("returns null idempotently when no pending payment is found", async () => {
    mocks.lockByProviderRef.mockResolvedValue(null);

    const result = await publicationPaymentsService.settle({
      providerRef: "candidate-pub-unknown",
      result: "approved",
    });

    expect(result).toBeNull();
    expect(mocks.settlePaid).not.toHaveBeenCalled();
    expect(mocks.publishProfile).not.toHaveBeenCalled();
  });

  it("returns null when settlePaid returns null (already settled)", async () => {
    mocks.lockByProviderRef.mockResolvedValue(makePayment());
    mocks.settlePaid.mockResolvedValue(null);

    const result = await publicationPaymentsService.settle({
      providerRef: "candidate-pub-abc",
      result: "approved",
    });

    expect(result).toBeNull();
    expect(mocks.publishProfile).not.toHaveBeenCalled();
  });
});