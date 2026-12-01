import { NextRequest } from "next/server";
import { requireAdmin } from "@/lib/server/auth/require-admin";
import { adminService } from "@/lib/server/services/admin.service";
import { paginationSchema } from "@/lib/server/validations/admin.schemas";
import { json, toProblem } from "@/lib/server/errors";

export async function GET(request: NextRequest) {
  try {
    await requireAdmin();
    const params = Object.fromEntries(new URL(request.url).searchParams);
    const parsed = paginationSchema.parse(params);
    const limit = parsed.pageSize ?? 20;
    const result = await adminService.listActivity(limit);
    return json(200, result);
  } catch (err) {
    return toProblem(err);
  }
}