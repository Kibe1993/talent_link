import { NextRequest } from "next/server";
import { requireRole } from "@/lib/server/auth/require-role";
import { applicationsService } from "@/lib/server/services/applications.service";
import { json, toProblem } from "@/lib/server/errors";
import { z } from "zod";
import { checkApiRateLimit } from "@/lib/server/rate-limit-guard";

const reviewSchema = z.object({
  status: z.enum(["reviewed", "declined", "withdrawn"]),
});

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const principal = await requireRole("candidate");
    const { id } = await params;
    const applications = await applicationsService.listForCandidate(principal.userId);
    const application = applications.find((a) => a.id === id);
    if (!application) {
      return json(404, { error: "not_found" });
    }
    return json(200, application);
  } catch (err) {
    return toProblem(err);
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const parsed = reviewSchema.parse(body);

    if (parsed.status === "withdrawn") {
      const principal = await requireRole("candidate");
      const rateLimited = await checkApiRateLimit(request, principal, { tier: "moderate", action: "api.review" });
      if (rateLimited) return rateLimited;
      const application = await applicationsService.withdrawApplication(principal.userId, id);
      return json(200, application);
    }

    const principal = await requireRole("employer");
    const rateLimited = await checkApiRateLimit(request, principal, { tier: "moderate", action: "api.review" });
    if (rateLimited) return rateLimited;
    const application = await applicationsService.reviewApplication(principal.userId, id, parsed.status);
    return json(200, application);
  } catch (err) {
    return toProblem(err);
  }
}