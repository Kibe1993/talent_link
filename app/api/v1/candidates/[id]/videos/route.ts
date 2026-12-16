import { NextRequest } from "next/server";
import { requireAuth } from "@/lib/server/auth/require-auth";
import { candidateVideosService, assertVideoKind, assertVideoLanguage } from "@/lib/server/services/candidate-videos.service";
import { json, toProblem, ErrValidation, DomainError } from "@/lib/server/errors";
import { log } from "@/lib/server/logger";
import { checkApiRateLimit } from "@/lib/server/rate-limit-guard";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const principal = await requireAuth();
    const { id } = await context.params;
    const videos = await candidateVideosService.listVideos(principal.userId, id);
    return json(200, { videos });
  } catch (err) {
    return toProblem(err);
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  try {
    const principal = await requireAuth();
    const rateLimited = await checkApiRateLimit(request, principal, { tier: "expensive", action: "api.video-upload" });
    if (rateLimited) return rateLimited;

    const formData = await request.formData();
    const file = formData.get("file");
    const kindRaw = formData.get("kind");
    const languageRaw = formData.get("language");
    const durationStr = formData.get("durationSeconds");

    if (!(file instanceof File)) {
      return json(400, { error: "Missing video file" });
    }
    if (typeof kindRaw !== "string" || typeof languageRaw !== "string") {
      throw ErrValidation;
    }
    assertVideoKind(kindRaw);
    assertVideoLanguage(languageRaw);

    const bytes = Buffer.from(await file.arrayBuffer());
    const durationSeconds = durationStr ? parseInt(durationStr as string, 10) : null;

    const video = await candidateVideosService.uploadVideo({
      candidateUserId: principal.userId,
      candidateProfileId: id,
      bytes,
      mimeType: file.type,
      filename: file.name,
      kind: kindRaw,
      language: languageRaw,
      durationSeconds: Number.isFinite(durationSeconds) ? durationSeconds : null,
    });

    return json(201, { video });
  } catch (err) {
    if (!(err instanceof DomainError)) {
      log.error("candidate_video.upload_failed", {
        candidateProfileId: id,
        err: err instanceof Error ? err.message : String(err),
        stack: err instanceof Error ? err.stack : undefined,
      });
    }
    return toProblem(err);
  }
}