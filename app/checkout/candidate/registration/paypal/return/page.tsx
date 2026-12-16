import { redirect } from "next/navigation";
import { one } from "@/lib/marketplace/params";
import { capturePayPalOrder } from "@/lib/marketplace/providers";
import { registrationPaymentsService } from "@/lib/server/services/registration-payments.service";
import { log } from "@/lib/server/logger";

export const dynamic = "force-dynamic";

export default async function CandidateRegistrationPayPalReturnPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const orderId = one(params.token);
  if (!orderId) {
    redirect("/candidate/dashboard?registration_error=provider");
  }

  const captureResult = await capturePayPalOrder(orderId);

  const settled = await registrationPaymentsService.settle({
    providerRef: orderId,
    result: captureResult,
  });

  if (!settled || captureResult === "declined") {
    log.warn("candidate.paypal.registration.declined", { orderId });
    redirect("/candidate/dashboard?registration_error=1");
  }

  log.info("candidate.paypal.registration.completed", {
    orderId,
    candidateProfileId: settled.candidate_profile_id,
    paymentId: settled.id,
  });
  redirect("/candidate/dashboard?registration=paid");
}