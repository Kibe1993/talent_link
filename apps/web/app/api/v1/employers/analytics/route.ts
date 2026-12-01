import { requireRole } from "@/lib/server/auth/require-role";
import { employersService } from "@/lib/server/services/employers.service";
import { json, toProblem } from "@/lib/server/errors";

export async function GET() {
  try {
    const principal = await requireRole("employer");
    const analytics = await employersService.getAnalytics(principal.userId);
    return json(200, analytics);
  } catch (err) {
    return toProblem(err);
  }
}