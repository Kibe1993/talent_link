import { requireRole } from "@/lib/server/auth/require-role";
import { candidatesService } from "@/lib/server/services/candidates.service";
import { json, toProblem } from "@/lib/server/errors";

export async function GET() {
  try {
    const principal = await requireRole("candidate");
    const dashboard = await candidatesService.getDashboard(principal.userId);
    return json(200, dashboard);
  } catch (err) {
    return toProblem(err);
  }
}