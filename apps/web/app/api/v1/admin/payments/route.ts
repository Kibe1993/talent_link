import { NextRequest } from "next/server";
import { requireAdmin } from "@/lib/server/auth/require-admin";
import { paymentsService } from "@/lib/server/services/payments.service";
import { paginationSchema } from "@/lib/server/validations/admin.schemas";
import { json, toProblem } from "@/lib/server/errors";

export async function GET(request: NextRequest) {
  try {
    await requireAdmin();
    const params = Object.fromEntries(new URL(request.url).searchParams);
    const parsed = paginationSchema.parse(params);
    const limit = parsed.pageSize;
    const offset = (parsed.page - 1) * limit;
    let status = parsed.status ?? "";
    if (status === "completed") {
      status = "paid";
    }
    const result = await paymentsService.listForAdmin(status, limit, offset);
    return json(200, {
      items: result.payments,
      page: parsed.page,
      pageSize: limit,
      total: result.total,
      revenueSummary: result.revenue,
    });
  } catch (err) {
    return toProblem(err);
  }
}