import { withTransaction } from "../db";
import { paymentsRepository, type ScreeningPaymentRow } from "../repositories/payments.repository";
import { packagesRepository } from "../repositories/packages.repository";
import { candidateProfilesRepository } from "../repositories/candidate-profiles.repository";
import { ErrNotFound, ErrValidation, ErrForbidden } from "../errors";
import { log } from "../logger";
import { randomUUID } from "crypto";

export interface InitiateScreeningInput {
  candidateUserId: string;
  packageId: string;
  provider: "mpesa" | "paypal";
  phone: string | null;
}

export interface SettleScreeningInput {
  providerRef: string;
  result: "approved" | "declined";
}

export const screeningPaymentsService = {
  async initiate(input: InitiateScreeningInput): Promise<ScreeningPaymentRow> {
    const candidateProfile = await candidateProfilesRepository.findByUserId(input.candidateUserId);
    if (!candidateProfile) {
      throw ErrNotFound;
    }

    const pkg = await packagesRepository.findById(input.packageId);
    if (!pkg) {
      throw ErrNotFound;
    }
    if (pkg.package_type !== "candidate-screening") {
      throw ErrValidation;
    }

    const providerRef = randomUUID();
    const payment = await withTransaction(async (tx) => {
      return paymentsRepository.createScreeningPayment(tx, {
        candidateId: candidateProfile.id,
        packageId: input.packageId,
        provider: input.provider,
        providerRef,
        status: "pending",
        amountCents: pkg.price_cents,
        currency: pkg.currency,
        phone: input.phone,
      });
    });

    log.info("screening_payment.initiated", {
      paymentId: payment.id,
      candidateId: candidateProfile.id,
      packageId: input.packageId,
      provider: input.provider,
    });

    return payment;
  },

  async settle(input: SettleScreeningInput): Promise<ScreeningPaymentRow | null> {
    const payment = await paymentsRepository.getScreeningPaymentByProviderRef(input.providerRef);
    if (!payment) {
      throw ErrNotFound;
    }

    if (payment.status !== "pending") {
      log.info("screening_payment.already_settled", { paymentId: payment.id, status: payment.status });
      return payment;
    }

    const status = input.result === "approved" ? "paid" : "failed";
    const settled = await withTransaction(async (tx) => {
      return paymentsRepository.settleScreeningPayment(tx, payment.id, status, new Date());
    });

    if (settled) {
      log.info("screening_payment.settled", { paymentId: settled.id, status: settled.status });
    }

    return settled;
  },

  async hasScreeningAccess(candidateProfileId: string): Promise<boolean> {
    const paid = await paymentsRepository.findPaidScreeningForCandidate(candidateProfileId);
    return paid !== null;
  },

  async checkAccess(candidateUserId: string): Promise<{ allowed: boolean; payment: ScreeningPaymentRow | null }> {
    const candidateProfile = await candidateProfilesRepository.findByUserId(candidateUserId);
    if (!candidateProfile) {
      throw ErrNotFound;
    }
    const paid = await paymentsRepository.findPaidScreeningForCandidate(candidateProfile.id);
    return { allowed: paid !== null, payment: paid };
  },
};