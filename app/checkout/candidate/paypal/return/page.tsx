import { redirect } from "next/navigation";
import { one } from "@/lib/marketplace/params";
import { capturePayPalOrder } from "@/lib/marketplace/providers";
import { publicationPaymentsService } from "@/lib/server/services/publication-payments.service";
import { log } from "@/lib/server/logger";

export const dynamic = "force-dynamic";

export default async function CandidatePayPalReturnPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const orderId = one(params.token);
  if (!orderId) {
    redirect("/candidate/onboarding?payment_error=provider");
  }

  const captureResult = await capturePayPalOrder(orderId);

  const settled = await publicationPaymentsService.settle({
    providerRef: orderId,
    result: captureResult,
  });

  if (!settled || captureResult === "declined") {
    log.warn("candidate.paypal.capture.declined", { orderId });
    redirect("/candidate/onboarding?payment_error=1");
  }

  log.info("candidate.paypal.capture.completed", {
    orderId,
    candidateProfileId: settled.candidate_profile_id,
    paymentId: settled.id,
  });
  redirect("/candidate/dashboard?published=1");
}