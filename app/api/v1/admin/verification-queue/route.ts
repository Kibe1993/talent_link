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
    const limit = parsed.pageSize;
    const offset = (parsed.page - 1) * limit;
    const subjectType = params.subjectType === "candidate" || params.subjectType === "employer" ? params.subjectType : undefined;
    const result = await adminService.listVerificationQueue(limit, offset, subjectType);
    return json(200, {
      items: result.items,
      page: parsed.page,
      pageSize: limit,
      total: result.total,
    });
  } catch (err) {
    return toProblem(err);
  }
}