import { NextRequest } from "next/server";
import { requireRole } from "@/lib/server/auth/require-role";
import { publicationPaymentsService } from "@/lib/server/services/publication-payments.service";
import { publicationPaymentsRepository } from "@/lib/server/repositories/publication-payments.repository";
import { json, toProblem, ErrValidation, ErrNotFound, ErrForbidden } from "@/lib/server/errors";
import { checkApiRateLimit } from "@/lib/server/rate-limit-guard";

export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string; paymentId: string }> },
) {
  try {
    if (process.env.NODE_ENV === "production") {
      throw ErrNotFound;
    }

    const principal = await requireRole("candidate");
    const rateLimited = await checkApiRateLimit(request, principal, { tier: "sensitive", action: "api.settle-payment" });
    if (rateLimited) return rateLimited;
    const { id, paymentId } = await context.params;

    const body = (await request.json()) as { providerRef?: string; result?: string };
    if (!body || typeof body.providerRef !== "string" || (body.result !== "approved" && body.result !== "declined")) {
      throw ErrValidation;
    }

    const payment = await publicationPaymentsRepository.findById(paymentId);
    if (!payment) {
      throw ErrNotFound;
    }
    if (payment.candidate_profile_id !== id) {
      throw ErrForbidden;
    }

    const result = await publicationPaymentsService.settle({
      providerRef: body.providerRef,
      result: body.result as "approved" | "declined",
    });

    if (!result) {
      throw ErrNotFound;
    }

    return json(200, { payment: result });
  } catch (err) {
    return toProblem(err);
  }
}