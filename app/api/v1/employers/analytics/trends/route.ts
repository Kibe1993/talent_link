import { NextRequest } from "next/server";
import { requireRole } from "@/lib/server/auth/require-role";
import { employersService, type TrendPeriod } from "@/lib/server/services/employers.service";
import { ErrValidation } from "@/lib/server/errors";
import { json, toProblem } from "@/lib/server/errors";

export async function GET(request: NextRequest) {
  try {
    const principal = await requireRole("employer");
    const periodParam = new URL(request.url).searchParams.get("period") ?? "30d";
    if (periodParam !== "30d" && periodParam !== "90d" && periodParam !== "all") {
      throw ErrValidation;
    }
    const trends = await employersService.getTrends(principal.userId, periodParam as TrendPeriod);
    return json(200, trends);
  } catch (err) {
    return toProblem(err);
  }
}