import { marketplace } from "@/lib/marketplace/store";
import { rateLimit, WEBHOOK_RATE_LIMIT } from "@/lib/server/rate-limit";
import { json, toProblem } from "@/lib/server/errors";
import { ErrUnauthenticated } from "@/lib/server/errors";
import { log } from "@/lib/server/logger";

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
      await marketplace.applyProviderResult(checkoutRequestId, resultCode === 0 ? "approved" : "declined");
      log.info("webhook.mpesa.processed", { checkoutRequestId, approved: resultCode === 0 });
    }

    return Response.json({ ResultCode: 0, ResultDesc: "Accepted" });
  } catch (err) {
    log.warn("webhook.mpesa.failed", { err: err instanceof Error ? err.message : String(err) });
    return toProblem(err);
  }
}
