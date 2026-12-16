import { NextRequest } from "next/server";
import { requireAdmin } from "@/lib/server/auth/require-admin";
import { adminService } from "@/lib/server/services/admin.service";
import { json, toProblem } from "@/lib/server/errors";
import { checkApiRateLimit } from "@/lib/server/rate-limit-guard";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    await requireAdmin();
    const { id } = await params;
    const detail = await adminService.getEmployer(id);
    return json(200, detail);
  } catch (err) {
    return toProblem(err);
  }
}
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const principal = await requireAdmin();
    const rateLimited = await checkApiRateLimit(request, principal, { tier: "sensitive", action: "api.admin.delete-employer" });
    if (rateLimited) return rateLimited;
    const { id } = await params;
    await adminService.deleteEmployer(principal, id);
    return json(204, null);
  } catch (err) {
    return toProblem(err);
  }
}