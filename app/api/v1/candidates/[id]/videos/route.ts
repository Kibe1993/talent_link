import { NextRequest } from "next/server";
import { requireAuth } from "@/lib/server/auth/require-auth";
import { candidateVideosService } from "@/lib/server/services/candidate-videos.service";
import { json, toProblem } from "@/lib/server/errors";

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
  try {
    const principal = await requireAuth();
    const { id } = await context.params;

    const formData = await request.formData();
    const file = formData.get("file");
    const kind = formData.get("kind");
    const language = formData.get("language");
    const durationStr = formData.get("durationSeconds");

    if (!(file instanceof File)) {
      return json(400, { error: "Missing video file" });
    }

    const bytes = Buffer.from(await file.arrayBuffer());
    const durationSeconds = durationStr ? parseInt(durationStr as string, 10) : null;

    const video = await candidateVideosService.uploadVideo({
      candidateUserId: principal.userId,
      candidateProfileId: id,
      bytes,
      mimeType: file.type,
      filename: file.name,
      kind: (kind as string) ?? "introduction",
      language: (language as string) ?? "en",
      durationSeconds: Number.isFinite(durationSeconds) ? durationSeconds : null,
    });

    return json(201, { video });
  } catch (err) {
    return toProblem(err);
  }
}