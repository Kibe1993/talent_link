import { NextRequest, NextResponse } from "next/server";
import { requireCronSecret, withCronLock } from "@/lib/server/auth/require-cron";
import { resumeParseService } from "@/lib/server/services/resume-parse.service";

export async function GET(request: NextRequest): Promise<NextResponse> {
  const auth = requireCronSecret(request);
  if (!auth.ok) return auth.response;

  const result = await withCronLock("resume-parse", async () => {
    return resumeParseService.processPendingResumeJobs();
  });

  if ("skipped" in result) {
    return NextResponse.json({ skipped: true });
  }

  return NextResponse.json(result);
}