import { describe, expect, it } from "vitest";
import { normalizeKenyaPhone, planAmounts, planDays, providerMode, settle, subscriptionExpiry, subscriptionIsActive } from "./payments";
import type { Payment } from "./types";

describe("payment pipeline", () => {
  it("normalizes Safaricom numbers and prices the packages in shillings", () => {
    expect(normalizeKenyaPhone("0712 000 111")).toBe("254712000111");
    expect(normalizeKenyaPhone("+254712000111")).toBe("254712000111");
    expect(normalizeKenyaPhone("07123")).toBeNull();
    expect(planAmounts.bronze).toBe(1000);
    expect(planAmounts.silver).toBe(2500);
    expect(planAmounts.gold).toBe(5000);
    expect(planDays.bronze).toBe(30);
    expect(planDays.silver).toBe(90);
    expect(planDays.gold).toBe(180);
  });

  it("does not activate a package until the provider approves", () => {
    const pending: Payment = {
      id: "pay-1",
      userId: "user-employer",
      plan: "bronze",
      provider: "paypal",
      amount: 1000,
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
    expect(subscriptionExpiry(start, "bronze")).toBe("2026-01-31T00:00:00.000Z");
    expect(subscriptionExpiry(start, "gold")).toBe("2026-06-30T00:00:00.000Z");
    const active = { status: "active" as const, expiresAt: "2026-02-01T00:00:00.000Z" };
    expect(subscriptionIsActive(active, Date.parse("2026-01-15T00:00:00.000Z"))).toBe(true);
    expect(subscriptionIsActive(active, Date.parse("2026-02-01T00:00:00.000Z"))).toBe(false);
    expect(subscriptionIsActive({ status: "cancelled", expiresAt: "2026-02-01T00:00:00.000Z" })).toBe(false);
    expect(subscriptionIsActive({ status: "expired", expiresAt: "2026-02-01T00:00:00.000Z" })).toBe(false);
    expect(subscriptionIsActive({ status: "active", expiresAt: null })).toBe(false);
  });

  it("disables sandbox payment confirmation in production without live provider credentials", () => {
    const keys = ["NODE_ENV", "PAYPAL_CLIENT_ID", "PAYPAL_CLIENT_SECRET", "PAYPAL_API_BASE", "MPESA_CONSUMER_KEY", "MPESA_CONSUMER_SECRET", "MPESA_SHORTCODE", "MPESA_PASSKEY", "MPESA_CALLBACK_URL", "MPESA_API_BASE"] as const;
    const previous = keys.map((key) => process.env[key]);
    Reflect.set(process.env, "NODE_ENV", "production");
    keys.slice(1).forEach((key) => delete process.env[key]);
    process.env.PAYPAL_CLIENT_ID = "configured";
    process.env.PAYPAL_CLIENT_SECRET = "configured";
    process.env.PAYPAL_API_BASE = "https://api-m.sandbox.paypal.com";
    process.env.MPESA_CONSUMER_KEY = "configured";
    process.env.MPESA_CONSUMER_SECRET = "configured";
    process.env.MPESA_SHORTCODE = "configured";
    process.env.MPESA_PASSKEY = "configured";
    process.env.MPESA_CALLBACK_URL = "https://example.com/callback";
    process.env.MPESA_API_BASE = "https://sandbox.safaricom.co.ke";
    try {
      expect(providerMode("paypal")).toBe("disabled");
      expect(providerMode("mpesa")).toBe("disabled");
    } finally {
      keys.forEach((key, index) => {
        const value = previous[index];
        if (value === undefined) Reflect.deleteProperty(process.env, key);
        else Reflect.set(process.env, key, value);
      });
    }
  });
});
