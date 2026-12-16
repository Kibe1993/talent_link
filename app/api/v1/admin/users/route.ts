import { NextRequest } from "next/server";
import { requireAdmin } from "@/lib/server/auth/require-admin";
import { adminService } from "@/lib/server/services/admin.service";
import { userListSchema } from "@/lib/server/validations/admin.schemas";
import { json, toProblem } from "@/lib/server/errors";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    await requireAdmin();
    const params = Object.fromEntries(request.nextUrl.searchParams);
    const parsed = userListSchema.parse(params);
    const limit = parsed.pageSize;
    const offset = (parsed.page - 1) * limit;
    const result = await adminService.listUsers(parsed.search, parsed.role, parsed.status, limit, offset);
    return json(200, {
      items: result.items,
      page: parsed.page,
      pageSize: limit,
      total: result.total,
      adminCount: result.adminCount,
    });
  } catch (err) {
    return toProblem(err);
  }
}