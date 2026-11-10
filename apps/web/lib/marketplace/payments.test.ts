import { describe, expect, it } from "vitest";
import { normalizeKenyaPhone, planAmounts, settle, subscriptionExpiry, subscriptionIsActive } from "./payments";
import type { Payment } from "./types";

describe("payment pipeline", () => {
  it("normalizes Safaricom numbers and prices the packages in shillings", () => {
    expect(normalizeKenyaPhone("0712 000 111")).toBe("254712000111");
    expect(normalizeKenyaPhone("+254712000111")).toBe("254712000111");
    expect(normalizeKenyaPhone("07123")).toBeNull();
    expect(planAmounts.monthly).toBe(4999);
    expect(planAmounts.annual).toBe(39999);
  });

  it("does not activate a package until the provider approves", () => {
    const pending: Payment = {
      id: "pay-1",
      userId: "user-employer",
      plan: "monthly",
      provider: "paypal",
      amount: 4999,
      currency: "KES",
      phone: null,
      status: "pending",
      providerRef: null,
      checkoutUrl: "/checkout/pay-1",
      createdAt: "2026-11-10T00:00:00.000Z",
      paidAt: null,
    };
    expect(settle(pending, "declined", "2026-11-10T00:01:00.000Z").status).toBe("failed");
    const paid = settle(pending, "approved", "2026-11-10T00:01:00.000Z");
    expect(paid.status).toBe("paid");
    expect(settle(paid, "declined", "2026-11-10T00:02:00.000Z").status).toBe("paid");
  });

  it("grants contact access only while an active subscription is inside its paid period", () => {
    const start = "2026-01-01T00:00:00.000Z";
    expect(subscriptionExpiry(start, "monthly")).toBe("2026-01-31T00:00:00.000Z");
    expect(subscriptionExpiry(start, "annual")).toBe("2027-01-01T00:00:00.000Z");
    const active = { status: "active" as const, expiresAt: "2026-02-01T00:00:00.000Z" };
    expect(subscriptionIsActive(active, Date.parse("2026-01-15T00:00:00.000Z"))).toBe(true);
    expect(subscriptionIsActive(active, Date.parse("2026-02-01T00:00:00.000Z"))).toBe(false);
    expect(subscriptionIsActive({ status: "cancelled", expiresAt: "2026-02-01T00:00:00.000Z" })).toBe(false);
    expect(subscriptionIsActive({ status: "expired", expiresAt: "2026-02-01T00:00:00.000Z" })).toBe(false);
    expect(subscriptionIsActive({ status: "active", expiresAt: null })).toBe(false);
  });
});