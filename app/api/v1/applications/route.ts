import { NextRequest } from "next/server";
import { requireRole } from "@/lib/server/auth/require-role";
import { applicationsService } from "@/lib/server/services/applications.service";
import { json, toProblem } from "@/lib/server/errors";
import { z } from "zod";
import { checkApiRateLimit } from "@/lib/server/rate-limit-guard";

const applyForJobSchema = z.object({
  jobId: z.string().uuid(),
  message: z.string().max(2000).nullable().optional(),
});

export async function POST(request: NextRequest) {
  try {
    const principal = await requireRole("candidate");
    const rateLimited = await checkApiRateLimit(request, principal, { tier: "moderate", action: "api.apply" });
    if (rateLimited) return rateLimited;
    const body = await request.json();
    const parsed = applyForJobSchema.parse(body);
    const application = await applicationsService.applyForJob(principal.userId, {
      jobId: parsed.jobId,
      message: parsed.message ?? null,
    });
    return json(201, application);
  } catch (err) {
    return toProblem(err);
  }
}

export async function GET(request: NextRequest) {
  try {
    const principal = await requireRole("candidate");
    const jobId = new URL(request.url).searchParams.get("jobId");
    if (jobId) {
      const employerPrincipal = await requireRole("employer").catch(() => null);
      if (employerPrincipal) {
        const applications = await applicationsService.listForJob(employerPrincipal.userId, jobId);
        return json(200, { applications });
      }
    }
    const applications = await applicationsService.listForCandidate(principal.userId);
    return json(200, { applications });
  } catch (err) {
    return toProblem(err);
  }
}