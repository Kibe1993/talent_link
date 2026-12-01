import { NextRequest } from "next/server";
import { requireAdmin } from "@/lib/server/auth/require-admin";
import { adminService } from "@/lib/server/services/admin.service";
import { json, toProblem } from "@/lib/server/errors";

export async function PATCH(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const principal = await requireAdmin();
    const { id } = await params;
    await adminService.activateCandidate(principal, id);
    return json(200, { status: "ok" });
  } catch (err) {
    return toProblem(err);
  }
}