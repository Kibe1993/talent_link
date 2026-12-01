import { requireRole } from "@/lib/server/auth/require-role";
import { entitlementsService } from "@/lib/server/services/entitlements.service";
import { json, toProblem } from "@/lib/server/errors";

export async function GET() {
  try {
    const principal = await requireRole("employer");
    const contacts = await entitlementsService.listUnlocked(principal.userId);
    return json(200, { contacts });
  } catch (err) {
    return toProblem(err);
  }
}