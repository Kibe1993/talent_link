import { withTransaction } from "../db";
import {
  publicationPaymentsRepository,
  type PublicationPaymentRow,
  type PublicationPaymentProvider,
} from "../repositories/publication-payments.repository";
import { candidateProfilesRepository } from "../repositories/candidate-profiles.repository";
import { packagesRepository } from "../repositories/packages.repository";
import { publicationValidationService } from "./publication-validation.service";
import { createLiveCheckout } from "@/lib/marketplace/providers";
import { serverBaseUrl } from "@/lib/api";
import { ErrForbidden, ErrNotFound, DomainError } from "../errors";
import { log } from "../logger";

const DEFAULT_PUBLICATION_FEE_CENTS = 50_000;
const PUBLICATION_CURRENCY = "KES";

export interface InitiatePublicationInput {
  candidateUserId: string;
  candidateProfileId: string;
  provider: PublicationPaymentProvider;
  phone: string | null;
}

export interface InitiatePublicationResult {
  payment: PublicationPaymentRow;
  checkoutUrl: string;
}

function resolveFeeCents(): number {
  const raw = process.env.CANDIDATE_PUBLICATION_FEE_CENTS;
  if (raw === undefined || raw === null || raw === "") return DEFAULT_PUBLICATION_FEE_CENTS;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return DEFAULT_PUBLICATION_FEE_CENTS;
  return parsed;
}

function resolvePayPalReturnUrl(): string {
  return `${serverBaseUrl()}/checkout/candidate/paypal/return`;
}

function resolvePayPalCancelUrl(): string {
  return `${serverBaseUrl()}/candidate/onboarding?payment_error=cancelled`;
}

export const publicationPaymentsService = {
  async initiate(input: InitiatePublicationInput): Promise<InitiatePublicationResult> {
    const profile = await candidateProfilesRepository.findById(input.candidateProfileId);
    if (!profile) {
      throw ErrNotFound;
    }
    if (profile.user_id !== input.candidateUserId) {
      throw ErrForbidden;
    }

    const validation = await publicationValidationService.validate(input.candidateProfileId);
    if (!validation.ok) {
      if (validation.code === "video_required") {
        throw new DomainError(
          "video_required",
          409,
          "Video required",
          "Upload at least one video introduction to publish your profile.",
        );
      }
      throw new DomainError(
        "field_required",
        409,
        "Required fields missing",
        `Complete the following required fields before publishing: ${(validation.missing ?? []).join(", ")}.`,
      );
    }

    const pendingPayment = await publicationPaymentsRepository.findActivePendingByProfile(input.candidateProfileId);
    if (pendingPayment) {
      throw new DomainError(
        "payment_in_progress",
        409,
        "Payment in progress",
        "A payment is already in progress. Please complete or cancel it before starting a new one.",
      );
    }

    const amountCents = resolveFeeCents();
    const publicationPackage = await packagesRepository.listByType("candidate-publication");
    const packageId = publicationPackage[0]?.id ?? null;

    const providerRef = `candidate-pub-${crypto.randomUUID()}`;
    const origin = serverBaseUrl();
    const checkout = await createLiveCheckout({
      provider: input.provider,
      amount: amountCents,
      phone: input.phone,
      paymentId: providerRef,
      origin,
      paypalReturnUrl: resolvePayPalReturnUrl(),
      paypalCancelUrl: resolvePayPalCancelUrl(),
      description: "Talent Link candidate profile publication",
    });

    if (!checkout.ok) {
      log.warn("onboarding.publish.provider_unavailable", {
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

    const payment = await publicationPaymentsRepository.create({
      candidateProfileId: input.candidateProfileId,
      packageId,
      provider: input.provider,
      providerRef: checkout.providerRef,
      amountCents,
      currency: PUBLICATION_CURRENCY,
      phone: input.phone,
      checkoutUrl: checkout.checkoutUrl,
    });

    log.info("onboarding.publish.payment_initiated", {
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
  }): Promise<PublicationPaymentRow | null> {
    try {
      return await withTransaction(async (tx) => {
        const payment = await publicationPaymentsRepository.lockByProviderRef(tx, input.providerRef);
        if (!payment) {
          return null;
        }

        if (input.result === "approved") {
          const settled = await publicationPaymentsRepository.settlePaid(tx, payment.id);
          if (!settled) {
            return null;
          }
          await publicationPaymentsRepository.publishProfile(tx, payment.candidate_profile_id, payment.id);
          log.info("onboarding.publish.completed", {
            candidateProfileId: payment.candidate_profile_id,
            paymentId: payment.id,
            providerRef: input.providerRef,
          });
          return settled;
        }

        const failed = await publicationPaymentsRepository.settleFailed(tx, payment.id);
        log.info("onboarding.publish.failed", {
          candidateProfileId: payment.candidate_profile_id,
          paymentId: payment.id,
          providerRef: input.providerRef,
        });
        return failed;
      });
    } catch (err) {
      log.error("onboarding.publish.settlement_inconsistent", {
        providerRef: input.providerRef,
        result: input.result,
        err: err instanceof Error ? err.message : String(err),
      });
      throw err;
    }
  },
};