import { redirect } from "next/navigation";
import { one } from "@/lib/marketplace/params";
import { capturePayPalOrder } from "@/lib/marketplace/providers";
import { marketplace } from "@/lib/marketplace/store";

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
  const result = await capturePayPalOrder(orderId);
  await marketplace.applyProviderResult(orderId, result);
  redirect(result === "approved" ? "/pricing?subscribed=1" : "/pricing?error=provider");
}
