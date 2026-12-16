import { NextRequest } from "next/server";
import { requireRole } from "@/lib/server/auth/require-role";
import { entitlementsService } from "@/lib/server/services/entitlements.service";
import { unlockSchema } from "@/lib/server/validations/entitlements.schemas";
import { json, toProblem } from "@/lib/server/errors";
import { checkApiRateLimit } from "@/lib/server/rate-limit-guard";

export async function POST(request: NextRequest) {
  try {
    const principal = await requireRole("employer");
    const rateLimited = await checkApiRateLimit(request, principal, { tier: "sensitive", action: "api.unlock" });
    if (rateLimited) return rateLimited;
    const body = await request.json();
    const parsed = unlockSchema.parse(body);
    const result = await entitlementsService.unlock(principal.userId, parsed.candidateId);
    return json(200, result);
  } catch (err) {
    return toProblem(err);
  }
}