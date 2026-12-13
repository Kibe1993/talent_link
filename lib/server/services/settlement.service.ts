import { withTransaction } from "../db";
import { paymentsRepository, type PaymentRow } from "../repositories/payments.repository";
import { packagesRepository } from "../repositories/packages.repository";
import { entitlementsRepository, type EntitlementRow, type ActiveEntitlementRow } from "../repositories/entitlements.repository";
import { log } from "../logger";

export interface SettlePaymentInput {
  paymentId: string;
  provider: string;
  result: "approved" | "declined";
  packageId: string;
  employerId: string;
  amountCents: number;
  currency: string;
  providerRef: string;
}

export type SettlePaymentResult =
  | { ok: true; payment: PaymentRow; entitlement: EntitlementRow | ActiveEntitlementRow | null }
  | { ok: false; code: "missing" | "owner_mismatch" | "amount_mismatch" };

function assertPaymentOwnership(payment: PaymentRow, employerId: string): boolean {
  return payment.employer_id === employerId;
}

function assertPaymentAmount(payment: PaymentRow, expectedAmountCents: number): boolean {
  return payment.amount_cents === expectedAmountCents;
}

export const settlementService = {
  async settlePayment(input: SettlePaymentInput): Promise<SettlePaymentResult> {
    const pkg = await packagesRepository.findById(input.packageId);
    if (!pkg) {
      log.warn("settlement.package_not_found", { packageId: input.packageId, paymentId: input.paymentId });
      return { ok: false, code: "missing" };
    }

    const payment = await paymentsRepository.findById(input.paymentId);
    if (!payment) {
      log.warn("settlement.payment_not_found", { paymentId: input.paymentId });
      return { ok: false, code: "missing" };
    }

    if (!assertPaymentOwnership(payment, input.employerId)) {
      log.warn("settlement.owner_mismatch", {
        paymentId: input.paymentId,
        paymentEmployerId: payment.employer_id,
        inputEmployerId: input.employerId,
      });
      return { ok: false, code: "owner_mismatch" };
    }

    if (!assertPaymentAmount(payment, pkg.price_cents)) {
      log.warn("settlement.amount_mismatch", {
        paymentId: input.paymentId,
        paymentAmountCents: payment.amount_cents,
        packagePriceCents: pkg.price_cents,
      });
      return { ok: false, code: "amount_mismatch" };
    }

    if (input.result === "declined") {
      const failed = await withTransaction(async (tx) => {
        return paymentsRepository.settle(tx, input.paymentId, "failed", new Date());
      });
      if (!failed) {
        const current = await paymentsRepository.findById(input.paymentId);
        return { ok: true, payment: current ?? payment, entitlement: null };
      }
      log.info("settlement.declined", { paymentId: input.paymentId, provider: input.provider });
      return { ok: true, payment: failed, entitlement: null };
    }

    return withTransaction(async (tx) => {
      const settled = await paymentsRepository.settle(tx, input.paymentId, "paid", new Date());

      if (!settled) {
        const currentPayment = await paymentsRepository.findById(input.paymentId);
        const existingEntitlement = await entitlementsRepository.getActiveForEmployer(input.employerId);
        log.info("settlement.idempotent", { paymentId: input.paymentId, provider: input.provider });
        return { ok: true, payment: currentPayment ?? payment, entitlement: existingEntitlement };
      }

      const entitlement = await entitlementsRepository.create(tx, {
        employerId: input.employerId,
        packageId: input.packageId,
        paymentId: input.paymentId,
        amountCents: input.amountCents,
        currency: input.currency,
        unlockLimit: pkg.contact_unlock_limit,
        accessDays: pkg.access_duration_days,
      });

      if (!entitlement) {
        const existing = await entitlementsRepository.getActiveForEmployer(input.employerId);
        log.info("settlement.entitlement_exists", { paymentId: input.paymentId, employerId: input.employerId });
        return { ok: true, payment: settled, entitlement: existing };
      }

      log.info("settlement.completed", {
        paymentId: input.paymentId,
        entitlementId: entitlement.id,
        provider: input.provider,
        unlockLimit: entitlement.unlock_limit,
        expiresAt: entitlement.expires_at,
      });

      return { ok: true, payment: settled, entitlement };
    });
  },
};