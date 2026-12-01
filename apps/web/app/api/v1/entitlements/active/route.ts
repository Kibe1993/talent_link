import { requireRole } from "@/lib/server/auth/require-role";
import { entitlementsService } from "@/lib/server/services/entitlements.service";
import { json, toProblem } from "@/lib/server/errors";

export async function GET() {
  try {
    const principal = await requireRole("employer");
    const entitlement = await entitlementsService.getActive(principal.userId);
    return json(200, entitlement);
  } catch (err) {
    return toProblem(err);
  }
}