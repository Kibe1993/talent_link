import { redirect } from "next/navigation";
import { one } from "@/lib/marketplace/params";
import { capturePayPalOrder } from "@/lib/marketplace/providers";
import { marketplace } from "@/lib/marketplace/store";
import { paymentsRepository } from "@/lib/server/repositories/payments.repository";
import { settlementService } from "@/lib/server/services/settlement.service";
import { log } from "@/lib/server/logger";

export const dynamic = "force-dynamic";

export default async function PayPalReturnPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const orderId = one(params.token);
  if (!orderId) {
    redirect("/pricing?error=provider");
  }
  const captureResult = await capturePayPalOrder(orderId);

  const payment = await paymentsRepository.findByProviderRef(orderId);
  if (payment) {
    const result = await settlementService.settlePayment({
      paymentId: payment.id,
      provider: "paypal",
      result: captureResult,
      packageId: payment.package_id,
      employerId: payment.employer_id,
      amountCents: payment.amount_cents,
      currency: payment.currency,
      providerRef: orderId,
    });

    if (!result.ok || captureResult === "declined") {
      const errorCode = !result.ok ? result.code : "declined";
      log.warn("paypal.capture.settlement_failed", { orderId, code: errorCode });
      redirect(`/pricing?error=${errorCode}`);
    }

    log.info("paypal.capture.completed", {
      orderId,
      status: result.payment.status,
      entitlementId: result.entitlement?.id ?? null,
    });
    redirect("/employer/dashboard");
  }

  await marketplace.applyProviderResult(orderId, captureResult);
  log.info("paypal.capture.file_store_fallback", { orderId, result: captureResult });
  redirect(captureResult === "approved" ? "/pricing?subscribed=1" : "/pricing?error=provider");
}
