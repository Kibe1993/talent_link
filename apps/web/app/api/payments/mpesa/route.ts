import { marketplace } from "@/lib/marketplace/store";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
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
    await marketplace.applyProviderResult(checkoutRequestId, resultCode === 0 ? "approved" : "declined");
  }
  return Response.json({ ResultCode: 0, ResultDesc: "Accepted" });
}
