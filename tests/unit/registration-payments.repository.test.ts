import { vi, describe, it, expect, beforeEach, afterEach } from "vitest";

const mocks = vi.hoisted(() => ({
  poolQuery: vi.fn(),
  txQuery: vi.fn(),
}));

vi.mock("@/lib/server/db", () => ({
  getPool: async () => ({ query: mocks.poolQuery }),
}));

import { registrationPaymentsRepository } from "@/lib/server/repositories/registration-payments.repository";
import type { RegistrationPaymentRow } from "@/lib/server/repositories/registration-payments.repository";

const PROFILE_ID = "profile-uuid-1";

function makeRow(overrides: Partial<RegistrationPaymentRow> = {}): RegistrationPaymentRow {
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

describe("registrationPaymentsRepository", () => {
  beforeEach(() => {
    mocks.poolQuery.mockReset();
    mocks.txQuery.mockReset();
  });

  afterEach(() => vi.clearAllMocks());

  it("create inserts a row with status='pending' and returns it", async () => {
    const row = makeRow();
    mocks.poolQuery.mockResolvedValue([row]);

    const result = await registrationPaymentsRepository.create({
      candidateProfileId: PROFILE_ID,
      provider: "paypal",
      providerRef: "candidate-reg-abc",
      amountCents: 50000,
      currency: "KES",
      phone: null,
      checkoutUrl: "https://checkout.example.com",
    });

    expect(result).toEqual(row);
    const [sql, params] = mocks.poolQuery.mock.calls[0];
    expect(sql).toContain("INSERT INTO candidate_registration_payments");
    expect(sql).toContain("'pending'");
    expect(params).toEqual([PROFILE_ID, "paypal", "candidate-reg-abc", 50000, "KES", null, "https://checkout.example.com"]);
  });

  it("findByProviderRef returns the matching row or null", async () => {
    const row = makeRow();
    mocks.poolQuery.mockResolvedValue([row]);

    const result = await registrationPaymentsRepository.findByProviderRef("candidate-reg-abc");
    expect(result).toEqual(row);

    mocks.poolQuery.mockResolvedValue([]);
    const empty = await registrationPaymentsRepository.findByProviderRef("missing");
    expect(empty).toBeNull();
  });

  it("findPaidByProfile queries with status='paid' LIMIT 1", async () => {
    const paid = makeRow({ status: "paid", paid_at: new Date() });
    mocks.poolQuery.mockResolvedValue([paid]);

    const result = await registrationPaymentsRepository.findPaidByProfile(PROFILE_ID);
    expect(result).toEqual(paid);
    const [sql, params] = mocks.poolQuery.mock.calls[0];
    expect(sql).toContain("status = 'paid'");
    expect(sql).toContain("LIMIT 1");
    expect(params).toEqual([PROFILE_ID]);
  });

  it("findActiveByProfile excludes failed rows and orders by created_at DESC", async () => {
    mocks.poolQuery.mockResolvedValue([makeRow({ status: "pending" })]);

    await registrationPaymentsRepository.findActiveByProfile(PROFILE_ID);
    const [sql] = mocks.poolQuery.mock.calls[0];
    expect(sql).toContain("status != 'failed'");
    expect(sql).toContain("ORDER BY created_at DESC");
  });

  it("lockByProviderRef selects WHERE status='pending' FOR UPDATE via tx", async () => {
    const pending = makeRow();
    mocks.txQuery.mockResolvedValue([pending]);

    const result = await registrationPaymentsRepository.lockByProviderRef({ query: mocks.txQuery } as never, "candidate-reg-abc");
    expect(result).toEqual(pending);
    const [sql, params] = mocks.txQuery.mock.calls[0];
    expect(sql).toContain("status = 'pending'");
    expect(sql).toContain("FOR UPDATE");
    expect(params).toEqual(["candidate-reg-abc"]);
  });

  it("lockByProviderRef returns null for already-settled rows", async () => {
    mocks.txQuery.mockResolvedValue([]);
    const result = await registrationPaymentsRepository.lockByProviderRef({ query: mocks.txQuery } as never, "candidate-reg-abc");
    expect(result).toBeNull();
  });

  it("settlePaid transitions to paid and second call returns null (idempotent guard)", async () => {
    const paid = makeRow({ status: "paid", paid_at: new Date() });
    mocks.txQuery.mockResolvedValueOnce([paid]).mockResolvedValueOnce([]);

    const first = await registrationPaymentsRepository.settlePaid({ query: mocks.txQuery } as never, "pay-uuid-1");
    expect(first).toEqual(paid);
    const [sql] = mocks.txQuery.mock.calls[0];
    expect(sql).toContain("status = 'paid'");
    expect(sql).toContain("paid_at = now()");
    expect(sql).toContain("status = 'pending'");

    const second = await registrationPaymentsRepository.settlePaid({ query: mocks.txQuery } as never, "pay-uuid-1");
    expect(second).toBeNull();
  });

  it("settleFailed transitions to failed", async () => {
    const failed = makeRow({ status: "failed" });
    mocks.txQuery.mockResolvedValue([failed]);

    const result = await registrationPaymentsRepository.settleFailed({ query: mocks.txQuery } as never, "pay-uuid-1");
    expect(result).toEqual(failed);
    const [sql] = mocks.txQuery.mock.calls[0];
    expect(sql).toContain("status = 'failed'");
    expect(sql).toContain("status = 'pending'");
  });

  it("all queries use parameterized placeholders (no string interpolation of values)", async () => {
    mocks.poolQuery.mockResolvedValue([makeRow()]);
    await registrationPaymentsRepository.findByProviderRef("candidate-reg-abc");
    const [sql] = mocks.poolQuery.mock.calls[0];
    expect(sql).toContain("$1");
    expect(sql).not.toContain("candidate-reg-abc");
  });
});