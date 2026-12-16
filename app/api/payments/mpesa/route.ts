import { marketplace } from "@/lib/marketplace/store";
import { rateLimit, WEBHOOK_RATE_LIMIT } from "@/lib/server/rate-limit";
import { json, toProblem } from "@/lib/server/errors";
import { ErrUnauthenticated } from "@/lib/server/errors";
import { log } from "@/lib/server/logger";
import { paymentsRepository } from "@/lib/server/repositories/payments.repository";
import { publicationPaymentsRepository } from "@/lib/server/repositories/publication-payments.repository";
import { registrationPaymentsRepository } from "@/lib/server/repositories/registration-payments.repository";
import { publicationPaymentsService } from "@/lib/server/services/publication-payments.service";
import { registrationPaymentsService } from "@/lib/server/services/registration-payments.service";
import { settlementService } from "@/lib/server/services/settlement.service";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const secret = process.env.MPESA_WEBHOOK_SECRET;
    if (!secret) {
      return json(503, { error: "MPESA_WEBHOOK_SECRET not configured" });
    }

    const authHeader = request.headers.get("authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      throw ErrUnauthenticated;
    }
    const token = authHeader.slice("Bearer ".length);
    if (token.length === 0 || token !== secret) {
      throw ErrUnauthenticated;
    }

    const rateLimitResult = await rateLimit("webhook:mpesa", WEBHOOK_RATE_LIMIT);
    if (!rateLimitResult.allowed) {
      return json(429, { error: "Rate limit exceeded" });
    }

    let checkoutRequestId = "";
    let resultCode = 1;
    try {
      const body = (await request.json()) as {
        Body?: { stkCallback?: { CheckoutRequestID?: string; ResultCode?: number } };
      };
      checkoutRequestId = body.Body?.stkCallback?.CheckoutRequestID ?? "";
      resultCode = body.Body?.stkCallback?.ResultCode ?? 1;
    } catch {
      return Response.json({ ResultCode: 0, ResultDesc: "Accepted" });
    }

    if (checkoutRequestId) {
      const approved = resultCode === 0;
      const payment = await paymentsRepository.findByProviderRef(checkoutRequestId);

      if (payment) {
        const result = await settlementService.settlePayment({
          paymentId: payment.id,
          provider: "mpesa",
          result: approved ? "approved" : "declined",
          packageId: payment.package_id,
          employerId: payment.employer_id,
          amountCents: payment.amount_cents,
          currency: payment.currency,
          providerRef: checkoutRequestId,
        });
        log.info("webhook.mpesa.processed", {
          checkoutRequestId,
          approved,
          ok: result.ok,
          code: result.ok ? undefined : result.code,
        });
      } else {
        const candidatePayment = await publicationPaymentsRepository.findByProviderRef(checkoutRequestId);
        if (candidatePayment) {
          const settled = await publicationPaymentsService.settle({
            providerRef: checkoutRequestId,
            result: approved ? "approved" : "declined",
          });
          log.info("webhook.mpesa.candidate_publication.processed", {
            checkoutRequestId,
            approved,
            paymentId: settled?.id ?? null,
            candidateProfileId: settled?.candidate_profile_id ?? null,
          });
        } else {
          const regPayment = await registrationPaymentsRepository.findByProviderRef(checkoutRequestId);
          if (regPayment) {
            const settled = await registrationPaymentsService.settle({
              providerRef: checkoutRequestId,
              result: approved ? "approved" : "declined",
            });
            log.info("webhook.mpesa.registration.processed", {
              checkoutRequestId,
              approved,
              paymentId: settled?.id ?? null,
              candidateProfileId: settled?.candidate_profile_id ?? null,
            });
          } else {
            await marketplace.applyProviderResult(checkoutRequestId, approved ? "approved" : "declined");
            log.info("webhook.mpesa.file_store_fallback", { checkoutRequestId, approved });
          }
        }
      }
    }

    return Response.json({ ResultCode: 0, ResultDesc: "Accepted" });
  } catch (err) {
    log.warn("webhook.mpesa.failed", { err: err instanceof Error ? err.message : String(err) });
    return toProblem(err);
  }
}
