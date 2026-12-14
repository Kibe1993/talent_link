import { withTransaction } from "../db";
import {
  registrationPaymentsRepository,
  type RegistrationPaymentRow,
  type RegistrationPaymentProvider,
} from "../repositories/registration-payments.repository";
import { publicationPaymentsRepository } from "../repositories/publication-payments.repository";
import { candidateProfilesRepository } from "../repositories/candidate-profiles.repository";
import { createLiveCheckout } from "@/lib/marketplace/providers";
import { serverBaseUrl } from "@/lib/api";
import { ErrForbidden, ErrNotFound, DomainError } from "../errors";
import { log } from "../logger";

const DEFAULT_REGISTRATION_FEE_CENTS = 50_000;
const REGISTRATION_CURRENCY = "KES";

function resolveFeeCents(): number {
  const raw = process.env.CANDIDATE_REGISTRATION_FEE_CENTS;
  if (raw === undefined || raw === null || raw === "") return DEFAULT_REGISTRATION_FEE_CENTS;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return DEFAULT_REGISTRATION_FEE_CENTS;
  return parsed;
}

function resolvePayPalReturnUrl(): string {
  return `${serverBaseUrl()}/checkout/candidate/registration/paypal/return`;
}

function resolvePayPalCancelUrl(): string {
  return `${serverBaseUrl()}/candidate/dashboard?registration_error=cancelled`;
}

export interface BeginRegistrationPaymentInput {
  candidateUserId: string;
  candidateProfileId: string;
  provider: RegistrationPaymentProvider;
  phone: string | null;
}

export interface BeginRegistrationPaymentResult {
  payment: RegistrationPaymentRow;
  checkoutUrl: string;
}

export const registrationPaymentsService = {
  async beginPayment(input: BeginRegistrationPaymentInput): Promise<BeginRegistrationPaymentResult> {
    const profile = await candidateProfilesRepository.findById(input.candidateProfileId);
    if (!profile) {
      throw ErrNotFound;
    }
    if (profile.user_id !== input.candidateUserId) {
      throw ErrForbidden;
    }

    const alreadyPaid = await this.hasPaidRegistrationFee(input.candidateProfileId);
    if (alreadyPaid) {
      throw new DomainError(
        "already_paid",
        409,
        "Registration fee already paid",
        "You have already paid the registration fee.",
      );
    }

    const activePayment = await registrationPaymentsRepository.findActiveByProfile(input.candidateProfileId);
    if (activePayment && activePayment.status === "pending") {
      throw new DomainError(
        "payment_in_progress",
        409,
        "Payment in progress",
        "A payment is already in progress. Please complete or cancel it before starting a new one.",
      );
    }

    const amountCents = resolveFeeCents();
    const providerRef = `candidate-reg-${crypto.randomUUID()}`;
    const origin = serverBaseUrl();
    const checkout = await createLiveCheckout({
      provider: input.provider,
      amount: amountCents,
      phone: input.phone,
      paymentId: providerRef,
      origin,
      paypalReturnUrl: resolvePayPalReturnUrl(),
      paypalCancelUrl: resolvePayPalCancelUrl(),
      description: "Talent Link candidate registration fee",
    });

    if (!checkout.ok) {
      log.warn("candidate.registration.fee.provider_unavailable", {
        candidateProfileId: input.candidateProfileId,
        provider: input.provider,
        detail: checkout.detail,
      });
      throw new DomainError(
        "provider_unavailable",
        503,
        "Payment provider unavailable",
        "Payment service is currently unavailable. Please try again later.",
      );
    }

    const payment = await registrationPaymentsRepository.create({
      candidateProfileId: input.candidateProfileId,
      provider: input.provider,
      providerRef: checkout.providerRef,
      amountCents,
      currency: REGISTRATION_CURRENCY,
      phone: input.phone,
      checkoutUrl: checkout.checkoutUrl,
    });

    log.info("candidate.registration.fee.initiated", {
      candidateProfileId: input.candidateProfileId,
      provider: input.provider,
      providerRef: checkout.providerRef,
      amountCents,
    });

    return { payment, checkoutUrl: checkout.checkoutUrl };
  },

  async settle(input: {
    providerRef: string;
    result: "approved" | "declined";
  }): Promise<RegistrationPaymentRow | null> {
    try {
      return await withTransaction(async (tx) => {
        const payment = await registrationPaymentsRepository.lockByProviderRef(tx, input.providerRef);
        if (!payment) {
          return null;
        }

        if (input.result === "approved") {
          const settled = await registrationPaymentsRepository.settlePaid(tx, payment.id);
          if (!settled) {
            return null;
          }
          log.info("candidate.registration.fee.paid", {
            candidateProfileId: payment.candidate_profile_id,
            paymentId: payment.id,
            providerRef: input.providerRef,
            amountCents: payment.amount_cents,
          });
          return settled;
        }

        const failed = await registrationPaymentsRepository.settleFailed(tx, payment.id);
        log.info("candidate.registration.fee.failed", {
          candidateProfileId: payment.candidate_profile_id,
          paymentId: payment.id,
          providerRef: input.providerRef,
        });
        return failed;
      });
    } catch (err) {
      log.error("candidate.registration.fee.settlement_inconsistent", {
        providerRef: input.providerRef,
        result: input.result,
        err: err instanceof Error ? err.message : String(err),
      });
      throw err;
    }
  },

  async findActivePayment(candidateProfileId: string): Promise<RegistrationPaymentRow | null> {
    return registrationPaymentsRepository.findActiveByProfile(candidateProfileId);
  },

  async hasPaidRegistrationFee(candidateProfileId: string): Promise<boolean> {
    const registrationPaid = await registrationPaymentsRepository.findPaidByProfile(candidateProfileId);
    if (registrationPaid) {
      return true;
    }

    const publicationPaid = await publicationPaymentsRepository.findPaidByProfile(candidateProfileId);
    if (publicationPaid) {
      return true;
    }

    return false;
  },
};