import { NextRequest } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/server/auth/require-role";
import { screeningPaymentsService } from "@/lib/server/services/screening-payments.service";
import { json, toProblem, ErrValidation } from "@/lib/server/errors";

const InitiateSchema = z.object({
  packageId: z.string().uuid(),
  provider: z.enum(["mpesa", "paypal"]),
  phone: z.string().nullable().optional(),
});

export async function POST(request: NextRequest) {
  try {
    const principal = await requireRole("candidate");
    const body = await request.json();
    const parsed = InitiateSchema.safeParse(body);
    if (!parsed.success) {
      throw ErrValidation;
    }

    const payment = await screeningPaymentsService.initiate({
      candidateUserId: principal.userId,
      packageId: parsed.data.packageId,
      provider: parsed.data.provider,
      phone: parsed.data.phone ?? null,
    });

    return json(201, { payment });
  } catch (err) {
    return toProblem(err);
  }
}