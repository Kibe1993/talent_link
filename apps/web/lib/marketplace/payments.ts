import type { Payment, PaymentProvider, PaymentStatus, PlanId, Subscription } from "./types";

export const planAmounts: Record<PlanId, number> = {
  monthly: 4999,
  annual: 39999,
};

const dayMs = 24 * 60 * 60 * 1000;

export function subscriptionExpiry(fromIso: string, plan: PlanId): string {
  const start = new Date(fromIso).getTime();
  const days = plan === "annual" ? 365 : 30;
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
  return value === "monthly" || value === "annual";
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

export function providerMode(provider: PaymentProvider): "sandbox" | "live" {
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
