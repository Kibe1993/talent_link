import { candidateProfilesRepository, type CandidateVideoRow } from "../repositories/candidate-profiles.repository";
import { employerProfilesRepository } from "../repositories/employer-profiles.repository";
import { entitlementsRepository } from "../repositories/entitlements.repository";
import { uploadVideoAsset, deleteCloudinaryAsset } from "../cloudinary/cloudinary-upload";
import { resolveAssetUrl } from "../media/asset-resolver";
import { ErrNotFound, ErrForbidden, ErrValidation, DomainError } from "../errors";
import { log } from "../logger";
import { VIDEO_MAX_BYTES } from "../uploads";

export type VideoKind = "general" | "guided";
export type VideoLanguage = "english" | "kiswahili";

const ALLOWED_MIME_TYPES = new Set(["video/mp4", "video/webm"]);
const ALLOWED_EXTENSIONS = new Set(["mp4", "webm"]);

const VALID_KINDS = new Set<VideoKind>(["general", "guided"]);
const VALID_LANGUAGES = new Set<VideoLanguage>(["english", "kiswahili"]);

export interface VideoUploadInput {
  candidateUserId: string;
  candidateProfileId: string;
  bytes: Buffer | Uint8Array;
  mimeType: string;
  filename: string;
  kind: VideoKind;
  language: VideoLanguage;
  durationSeconds: number | null;
}

function sizeLimitFor(_kind: VideoKind): number {
  return VIDEO_MAX_BYTES;
}

function checkVideoMagicBytes(bytes: Buffer | Uint8Array): boolean {
  const buf = Buffer.from(bytes);
  if (buf.length >= 12 && buf.subarray(4, 8).toString() === "ftyp") return true;
  if (buf.length >= 4 && buf.subarray(0, 4).toString("hex") === "1a45dfa3") return true;
  return false;
}

function validateVideo(mimeType: string, filename: string, sizeBytes: number, kind: VideoKind, bytes: Buffer | Uint8Array): void {
  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    throw new DomainError(
      "unsupported_video_format",
      400,
      "Unsupported video format",
      "Unsupported video format. Please upload an MP4 or WebM video.",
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
  if (!checkVideoMagicBytes(bytes)) {
    throw new DomainError(
      "invalid_video_content",
      400,
      "Invalid video content",
      "The file content does not match a valid MP4 or WebM video.",
    );
  }
  const limit = sizeLimitFor(kind);
  if (sizeBytes > limit) {
    throw new DomainError("video_too_large", 413, "Video too large", `Video must be ${Math.round(VIDEO_MAX_BYTES / 1_000_000)} MB or smaller.`);
  }
  if (sizeBytes === 0) {
    throw ErrValidation;
  }
}

function assertKind(value: string): asserts value is VideoKind {
  if (!VALID_KINDS.has(value as VideoKind)) {
    throw new DomainError(
      "unsupported_video_kind",
      400,
      "Unsupported video kind",
      "Video kind must be one of: general, guided.",
    );
  }
}

function assertLanguage(value: string): asserts value is VideoLanguage {
  if (!VALID_LANGUAGES.has(value as VideoLanguage)) {
    throw new DomainError(
      "unsupported_video_language",
      400,
      "Unsupported video language",
      "Video language must be one of: english, kiswahili.",
    );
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
    assertKind(input.kind);
    assertLanguage(input.language);

    const candidateProfile = await candidateProfilesRepository.findById(input.candidateProfileId);
    if (!candidateProfile) {
      throw ErrNotFound;
    }

    if (candidateProfile.user_id !== input.candidateUserId) {
      throw ErrForbidden;
    }

    validateVideo(input.mimeType, input.filename, input.bytes.byteLength, input.kind, input.bytes);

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
      kind: input.kind,
      language: input.language,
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

  async deleteVideo(input: {
    candidateUserId: string;
    candidateProfileId: string;
    videoId: string;
  }): Promise<void> {
    const candidateProfile = await candidateProfilesRepository.findById(input.candidateProfileId);
    if (!candidateProfile) {
      throw ErrNotFound;
    }
    if (candidateProfile.user_id !== input.candidateUserId) {
      throw ErrForbidden;
    }

    const videos = await candidateProfilesRepository.listVideos(input.candidateProfileId);
    const video = videos.find((v) => v.id === input.videoId);
    if (!video) {
      throw ErrNotFound;
    }

    if (video.cloudinary_public_id) {
      try {
        await deleteCloudinaryAsset(video.cloudinary_public_id, "video");
      } catch (err) {
        log.warn("candidate_video.cloudinary_delete_failed", {
          videoId: input.videoId,
          candidateProfileId: input.candidateProfileId,
          err: err instanceof Error ? err.message : String(err),
        });
      }
    }

    await candidateProfilesRepository.deleteVideo(input.videoId, input.candidateProfileId);

    log.info("candidate_video.deleted", {
      candidateProfileId: input.candidateProfileId,
      videoId: input.videoId,
      kind: video.kind,
    });
  },
};

export {
  validateVideo,
  assertKind as assertVideoKind,
  assertLanguage as assertVideoLanguage,
  VIDEO_MAX_BYTES,
  ALLOWED_MIME_TYPES,
  ALLOWED_EXTENSIONS,
};