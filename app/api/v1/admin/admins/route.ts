import { NextRequest } from "next/server";
import { requireAdmin } from "@/lib/server/auth/require-admin";
import { provisioningService } from "@/lib/server/services/provisioning.service";
import { provisionAdminSchema } from "@/lib/server/validations/admin.schemas";
import { json, toProblem } from "@/lib/server/errors";
import { checkApiRateLimit } from "@/lib/server/rate-limit-guard";

export async function POST(request: NextRequest) {
  try {
    const principal = await requireAdmin();
    const rateLimited = await checkApiRateLimit(request, principal, { tier: "sensitive", action: "api.admin.create-admin" });
    if (rateLimited) return rateLimited;
    const body = await request.json();
    const parsed = provisionAdminSchema.parse(body);
    const user = await provisioningService.provisionAdmin(principal, {
      clerkUserId: parsed.clerkUserId,
      email: parsed.email,
    });
    return json(201, user);
  } catch (err) {
    return toProblem(err);
  }
}