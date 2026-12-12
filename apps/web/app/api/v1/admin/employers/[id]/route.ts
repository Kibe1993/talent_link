import { NextRequest } from "next/server";
import { requireAdmin } from "@/lib/server/auth/require-admin";
import { adminService } from "@/lib/server/services/admin.service";
import { json, toProblem } from "@/lib/server/errors";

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
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const principal = await requireAdmin();
    const { id } = await params;
    await adminService.deleteEmployer(principal, id);
    return json(204, null);
  } catch (err) {
    return toProblem(err);
  }
}