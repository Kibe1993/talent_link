import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/server/auth/require-auth";
import { candidateVideosService } from "@/lib/server/services/candidate-videos.service";
import { json, toProblem } from "@/lib/server/errors";
import { checkApiRateLimit } from "@/lib/server/rate-limit-guard";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string; videoId: string }> },
) {
  try {
    const principal = await requireAuth();
    const { id, videoId } = await context.params;
    const { url, video } = await candidateVideosService.getSignedVideoUrl(
      principal.userId,
      id,
      videoId,
    );
    return json(200, { url, video });
  } catch (err) {
    return toProblem(err);
  }
}
export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string; videoId: string }> },
) {
  try {
    const principal = await requireAuth();
    const rateLimited = await checkApiRateLimit(request, principal, { tier: "expensive", action: "api.video-delete" });
    if (rateLimited) return rateLimited;
    const { id, videoId } = await context.params;
    await candidateVideosService.deleteVideo({
      candidateUserId: principal.userId,
      candidateProfileId: id,
      videoId,
    });
    return new NextResponse(null, { status: 204 });
  } catch (err) {
    return toProblem(err);
  }
}