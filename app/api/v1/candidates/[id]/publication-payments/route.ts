import { NextRequest } from "next/server";
import { requireRole } from "@/lib/server/auth/require-role";
import { publicationPaymentsService } from "@/lib/server/services/publication-payments.service";
import { rateLimit } from "@/lib/server/rate-limit";
import { json, toProblem, ErrValidation, DomainError } from "@/lib/server/errors";
import { checkApiRateLimit } from "@/lib/server/rate-limit-guard";

export const dynamic = "force-dynamic";

const PUBLISH_LIMIT = 10;
const PUBLISH_WINDOW_MS = 60 * 60 * 1000;

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const principal = await requireRole("candidate");
    const rateLimited = await checkApiRateLimit(request, principal, { tier: "sensitive", action: "api.publication-payment" });
    if (rateLimited) return rateLimited;
    const { id } = await context.params;

    const rateLimitResult = await rateLimit(`publish:${principal.userId}`, PUBLISH_LIMIT, PUBLISH_WINDOW_MS);
    if (!rateLimitResult.allowed) {
      return json(429, { error: "rate_limited", retryAfter: rateLimitResult.retryAfter });
    }

    const body = (await request.json()) as { provider?: string; phone?: string };
    if (!body || (body.provider !== "paypal" && body.provider !== "mpesa")) {
      throw ErrValidation;
    }
    const provider = body.provider as "paypal" | "mpesa";
    const phone = provider === "mpesa" ? (typeof body.phone === "string" ? body.phone : null) : null;
    if (provider === "mpesa" && !phone) {
      throw new DomainError("invalid_request", 400, "Bad request", "M-Pesa requires a phone number.");
    }

    const result = await publicationPaymentsService.initiate({
      candidateUserId: principal.userId,
      candidateProfileId: id,
      provider,
      phone,
    });

    return json(201, { payment: result.payment, checkoutUrl: result.checkoutUrl });
  } catch (err) {
    return toProblem(err);
  }
}