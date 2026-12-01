import { requireAdmin } from "@/lib/server/auth/require-admin";
import { adminService } from "@/lib/server/services/admin.service";
import { json, toProblem } from "@/lib/server/errors";

export async function GET() {
  try {
    await requireAdmin();
    const stats = await adminService.getStats();
    return json(200, stats);
  } catch (err) {
    return toProblem(err);
  }
}