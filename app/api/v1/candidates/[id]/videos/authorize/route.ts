import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { requireRole } from "@/lib/server/auth/require-role";
import { candidateProfilesRepository } from "@/lib/server/repositories/candidate-profiles.repository";
import { getCloudinaryClient } from "@/lib/server/cloudinary/cloudinary.client";
import { VIDEO_MAX_BYTES } from "@/lib/server/uploads";
import { json, toProblem, ErrValidation, ErrForbidden } from "@/lib/server/errors";
import { checkApiRateLimit } from "@/lib/server/rate-limit-guard";
import { z } from "zod";

const authorizeSchema = z.object({
  kind: z.enum(["general", "guided"]),
  language: z.enum(["english", "kiswahili"]),
  filename: z.string().min(1).max(255),
  sizeBytes: z.number().int().positive().max(VIDEO_MAX_BYTES),
  mimeType: z.enum(["video/mp4", "video/webm"]),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const principal = await requireRole("candidate");
    const rateLimited = await checkApiRateLimit(request, principal, { tier: "expensive", action: "api.video-authorize" });
    if (rateLimited) return rateLimited;

    const { id: candidateId } = await context.params;
    const body = await request.json();
    const parsed = authorizeSchema.parse(body);

    const profile = await candidateProfilesRepository.findById(candidateId);
    if (!profile) {
      return json(404, { error: "not_found" });
    }
    if (profile.user_id !== principal.userId) {
      throw ErrForbidden;
    }

    const client = getCloudinaryClient();
    const publicId = randomUUID();
    const folder = `hr-assistant/videos/${candidateId}`;
    const timestamp = Math.floor(Date.now() / 1000);

    const paramsToSign = {
      folder,
      public_id: publicId,
      resource_type: "video",
      overwrite: false,
      timestamp,
    };
    const signature = client.utils.api_sign_request(
      paramsToSign,
      process.env.CLOUDINARY_API_SECRET!,
    );

    const video = await candidateProfilesRepository.createVideoAuthorization(
      candidateId,
      parsed.kind,
      parsed.language,
      publicId,
    );

    return json(200, {
      videoId: video.id,
      uploadUrl: `https://api.cloudinary.com/v1_1/${process.env.CLOUDINARY_CLOUD_NAME}/video/upload`,
      signature,
      apiKey: process.env.CLOUDINARY_API_KEY!,
      timestamp,
      publicId,
      folder,
    });
  } catch (err) {
    return toProblem(err);
  }
}