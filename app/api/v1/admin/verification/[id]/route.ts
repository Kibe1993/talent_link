import { NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/server/auth/require-admin";
import { verificationsService } from "@/lib/server/services/verifications.service";
import { decideVerificationSchema } from "@/lib/server/validations/verifications.schemas";
import { json, toProblem } from "@/lib/server/errors";
import { checkApiRateLimit } from "@/lib/server/rate-limit-guard";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const principal = await requireAdmin();
    const rateLimited = await checkApiRateLimit(request, principal, { tier: "sensitive", action: "api.admin.verification" });
    if (rateLimited) return rateLimited;
    const { id } = await params;
    const body = await request.json();
    const parsed = decideVerificationSchema.parse(body);
    const verification = await verificationsService.decide(principal, id, {
      decision: parsed.decision,
      reason: parsed.reason,
    });
    revalidatePath("/admin/verification");
    revalidatePath("/admin");
    return json(200, { status: verification.status });
  } catch (err) {
    return toProblem(err);
  }
}