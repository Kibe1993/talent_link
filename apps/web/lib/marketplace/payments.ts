import type { Payment, PaymentProvider, PaymentStatus, PlanId, Subscription } from "./types";

function positiveIntegerSetting(name: string, fallback: number, max: number) {
  const value = Number(process.env[name]);
  return Number.isInteger(value) && value > 0 && value <= max ? value : fallback;
}

export const planAmounts: Record<PlanId, number> = {
  bronze: positiveIntegerSetting("EMPLOYER_BRONZE_AMOUNT_KES", 1000, 100_000_000),
  silver: positiveIntegerSetting("EMPLOYER_SILVER_AMOUNT_KES", 2500, 100_000_000),
  gold: positiveIntegerSetting("EMPLOYER_GOLD_AMOUNT_KES", 5000, 100_000_000),
};

export const planDays: Record<PlanId, number> = {
  bronze: positiveIntegerSetting("EMPLOYER_BRONZE_ACCESS_DAYS", 30, 3650),
  silver: positiveIntegerSetting("EMPLOYER_SILVER_ACCESS_DAYS", 90, 3650),
  gold: positiveIntegerSetting("EMPLOYER_GOLD_ACCESS_DAYS", 180, 3650),
};

export const planContactUnlockLimit: Record<PlanId, number> = {
  bronze: 5,
  silver: 20,
  gold: -1,
};

const dayMs = 24 * 60 * 60 * 1000;

export function subscriptionExpiry(fromIso: string, plan: PlanId): string {
  const start = new Date(fromIso).getTime();
  const days = planDays[plan];
  return new Date(start + days * dayMs).toISOString();
}

export function subscriptionIsActive(subscription: Pick<Subscription, "status" | "expiresAt">, now = Date.now()) {
  if (subscription.status !== "active" || !subscription.expiresAt) {
    return false;
  }
  return new Date(subscription.expiresAt).getTime() > now;
}

export function normalizeKenyaPhone(input: string) {
  const digits = input.replace(/\D/g, "");
  if (/^07\d{8}$/.test(digits)) {
    return `254${digits.slice(1)}`;
  }
  if (/^7\d{8}$/.test(digits)) {
    return `254${digits}`;
  }
  if (/^2547\d{8}$/.test(digits)) {
    return digits;
  }
  return null;
}

export function isProvider(value: string): value is PaymentProvider {
  return value === "paypal" || value === "mpesa";
}

export function isPlan(value: string): value is PlanId {
  return value === "bronze" || value === "silver" || value === "gold";
}

export function settle(payment: Payment, result: "approved" | "declined", paidAt: string): Payment {
  if (payment.status === "paid") {
    return payment;
  }
  const status: PaymentStatus = result === "approved" ? "paid" : "failed";
  return {
    ...payment,
    status,
    paidAt: status === "paid" ? paidAt : null,
  };
}

export function providerMode(provider: PaymentProvider): "sandbox" | "live" | "disabled" {
  if (process.env.NODE_ENV === "production") {
    if (provider === "paypal") {
      const liveBase = (process.env.PAYPAL_API_BASE ?? "https://api-m.sandbox.paypal.com").replace(/\/+$/, "") === "https://api-m.paypal.com";
      return process.env.PAYPAL_CLIENT_ID && process.env.PAYPAL_CLIENT_SECRET && liveBase ? "live" : "disabled";
    }
    const liveBase = (process.env.MPESA_API_BASE ?? "https://sandbox.safaricom.co.ke").replace(/\/+$/, "") === "https://api.safaricom.co.ke";
    const configured = Boolean(
      process.env.MPESA_CONSUMER_KEY && process.env.MPESA_CONSUMER_SECRET &&
      process.env.MPESA_SHORTCODE && process.env.MPESA_PASSKEY && process.env.MPESA_CALLBACK_URL && liveBase,
    );
    return configured ? "live" : "disabled";
  }
  if (process.env.PAYMENTS_MODE === "sandbox") {
    return "sandbox";
  }
  if (provider === "paypal") {
    return process.env.PAYPAL_CLIENT_ID && process.env.PAYPAL_CLIENT_SECRET ? "live" : "sandbox";
  }
  const ready = Boolean(
    process.env.MPESA_CONSUMER_KEY &&
      process.env.MPESA_CONSUMER_SECRET &&
      process.env.MPESA_SHORTCODE &&
      process.env.MPESA_PASSKEY &&
      process.env.MPESA_CALLBACK_URL,
  );
  return ready ? "live" : "sandbox";
}
