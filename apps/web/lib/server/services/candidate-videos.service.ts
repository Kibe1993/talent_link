import { candidateProfilesRepository, type CandidateVideoRow } from "../repositories/candidate-profiles.repository";
import { employerProfilesRepository } from "../repositories/employer-profiles.repository";
import { entitlementsRepository } from "../repositories/entitlements.repository";
import { uploadVideoAsset } from "../cloudinary/cloudinary-upload";
import { resolveAssetUrl } from "../media/asset-resolver";
import { ErrNotFound, ErrForbidden, ErrValidation, DomainError } from "../errors";
import { log } from "../logger";

const MAX_VIDEO_SIZE = 50 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(["video/mp4", "video/webm"]);
const ALLOWED_EXTENSIONS = new Set(["mp4", "webm"]);

export interface VideoUploadInput {
  candidateUserId: string;
  candidateProfileId: string;
  bytes: Buffer | Uint8Array;
  mimeType: string;
  filename: string;
  kind: string;
  language: string;
  durationSeconds: number | null;
}

function validateVideo(mimeType: string, filename: string, sizeBytes: number): void {
  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    throw new DomainError(
      "unsupported_video_format",
      400,
      "Unsupported video format",
      `Video must be one of: ${Array.from(ALLOWED_MIME_TYPES).join(", ")}`,
    );
  }
  const ext = filename.split(".").pop()?.toLowerCase() ?? "";
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    throw new DomainError(
      "unsupported_video_extension",
      400,
      "Unsupported video extension",
      `File extension must be one of: ${Array.from(ALLOWED_EXTENSIONS).join(", ")}`,
    );
  }
  if (sizeBytes > MAX_VIDEO_SIZE) {
    throw new DomainError(
      "video_too_large",
      413,
      "Video too large",
      `Video must be under ${MAX_VIDEO_SIZE / (1024 * 1024)}MB`,
    );
  }
  if (sizeBytes === 0) {
    throw ErrValidation;
  }
}

async function checkVideoAccess(requesterUserId: string, candidateProfileId: string): Promise<void> {
  const candidateProfile = await candidateProfilesRepository.findById(candidateProfileId);
  if (!candidateProfile) {
    throw ErrNotFound;
  }

  if (candidateProfile.user_id === requesterUserId) {
    return;
  }

  const employerProfile = await employerProfilesRepository.findByUserId(requesterUserId);
  if (employerProfile) {
    const entitlement = await entitlementsRepository.getActiveForEmployer(employerProfile.id);
    if (entitlement) {
      return;
    }
  }

  throw ErrForbidden;
}

export const candidateVideosService = {
  async uploadVideo(input: VideoUploadInput): Promise<CandidateVideoRow> {
    const candidateProfile = await candidateProfilesRepository.findById(input.candidateProfileId);
    if (!candidateProfile) {
      throw ErrNotFound;
    }

    if (candidateProfile.user_id !== input.candidateUserId) {
      throw ErrForbidden;
    }

    validateVideo(input.mimeType, input.filename, input.bytes.byteLength);

    const publicId = crypto.randomUUID();
    const folder = `hr-assistant/videos/${input.candidateProfileId}`;
    const cloudinaryResult = await uploadVideoAsset({
      bytes: input.bytes,
      mimeType: input.mimeType,
      folder,
      publicId,
      userId: input.candidateUserId,
      kind: input.kind,
      sizeBytes: input.bytes.byteLength,
    });

    const video = await candidateProfilesRepository.createVideo({
      profileId: input.candidateProfileId,
      kind: input.kind,
      storageKey: null,
      language: input.language,
      durationSeconds: input.durationSeconds,
      sizeBytes: input.bytes.byteLength,
      cloudinaryPublicId: cloudinaryResult.publicId,
      cloudinaryUrl: cloudinaryResult.cdnUrl,
    });

    log.info("candidate_video.uploaded", {
      videoId: video.id,
      candidateProfileId: input.candidateProfileId,
      sizeBytes: input.bytes.byteLength,
    });

    return video;
  },

  async listVideos(requesterUserId: string, candidateProfileId: string): Promise<CandidateVideoRow[]> {
    await checkVideoAccess(requesterUserId, candidateProfileId);
    return candidateProfilesRepository.listVideos(candidateProfileId);
  },

  async getSignedVideoUrl(
    requesterUserId: string,
    candidateProfileId: string,
    videoId: string,
  ): Promise<{ url: string; video: CandidateVideoRow }> {
    await checkVideoAccess(requesterUserId, candidateProfileId);

    const videos = await candidateProfilesRepository.listVideos(candidateProfileId);
    const video = videos.find((v) => v.id === videoId);
    if (!video) {
      throw ErrNotFound;
    }

    const url = await resolveAssetUrl({
      cloudinaryUrl: video.cloudinary_url,
      storageKey: video.storage_key,
      bucket: "videos",
      expiresInSeconds: 3600,
    });
    return { url, video };
  },
};

export { validateVideo, MAX_VIDEO_SIZE, ALLOWED_MIME_TYPES, ALLOWED_EXTENSIONS };