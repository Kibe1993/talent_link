import { NextRequest } from "next/server";
import { requireRole } from "@/lib/server/auth/require-role";
import { eventsService } from "@/lib/server/services/events.service";
import { eventsSearchSchema } from "@/lib/server/validations/verifications.schemas";
import { json, toProblem } from "@/lib/server/errors";
import { checkApiRateLimit } from "@/lib/server/rate-limit-guard";

export async function POST(request: NextRequest) {
  try {
    const principal = await requireRole("employer");
    const rateLimited = await checkApiRateLimit(request, principal, { tier: "cheap", action: "api.search" });
    if (rateLimited) return rateLimited;
    const body = await request.json();
    const parsed = eventsSearchSchema.parse(body);
    await eventsService.recordSearch(
      principal.userId,
      parsed.query,
      parsed.filters ?? {},
      parsed.resultCount ?? 0,
    );
    return json(204, null);
  } catch (err) {
    return toProblem(err);
  }
}