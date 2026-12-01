import { NextRequest } from "next/server";
import { requireAdmin } from "@/lib/server/auth/require-admin";
import { paymentsService } from "@/lib/server/services/payments.service";
import { refundSchema } from "@/lib/server/validations/payments.schemas";
import { json, toProblem } from "@/lib/server/errors";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const principal = await requireAdmin();
    const { id } = await params;
    const body = await request.json();
    const parsed = refundSchema.parse(body);
    const payment = await paymentsService.refund(principal, id, parsed.reason);
    return json(200, payment);
  } catch (err) {
    return toProblem(err);
  }
}