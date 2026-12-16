import { validateFile, uploadCandidateDocument, type DocumentKind } from "@/lib/server/uploads";
import { uploadImage, uploadVideoAsset, deleteCloudinaryAsset, type CloudinaryUploadResult } from "@/lib/server/cloudinary/cloudinary-upload";
import { candidateProfilesRepository } from "@/lib/server/repositories/candidate-profiles.repository";
import { employerProfilesRepository } from "@/lib/server/repositories/employer-profiles.repository";
import { DomainError } from "@/lib/server/errors";
import { log } from "@/lib/server/logger";

export type MediaKind = "photo" | "logo" | "video" | "resume" | "certificate" | "national-id";

export interface UploadMediaInput {
  userId: string;
  profileId: string;
  kind: MediaKind;
  bytes: Buffer;
  mime: string;
  filename?: string;
  language?: string;
  durationSeconds?: number | null;
  videoKind?: string;
}

export type UploadMediaResult =
  | { ok: true; cloudinary: { publicId: string; cdnUrl: string }; documentId?: string }
  | { ok: true; storage: { storageKey: string }; documentId: string }
  | { ok: false; error: DomainError };

const CLOUDINARY_KINDS = new Set<MediaKind>(["photo", "logo", "video"]);

function toValidationKind(kind: MediaKind): DocumentKind {
  if (kind === "logo") return "photo";
  return kind as DocumentKind;
}

function cloudinaryFolder(kind: MediaKind, profileId: string): string {
  return `hr-assistant/${kind}s/${profileId}`;
}

function validationError(code: "too_large" | "invalid_type" | "empty", kind: MediaKind): DomainError {
  if (code === "too_large") {
    return new DomainError("file_too_large", 400, "File too large", `Kind: ${kind}`);
  }
  if (code === "empty") {
    return new DomainError("file_empty", 400, "File is empty", `Kind: ${kind}`);
  }
  return new DomainError("file_invalid_type", 400, "File validation failed", `Kind: ${kind}, code: ${code}`);
}

async function uploadToCloudinary(input: UploadMediaInput): Promise<UploadMediaResult> {
  const validation = validateFile(toValidationKind(input.kind), input.bytes, input.mime, input.filename);
  if (!validation.ok) {
    return { ok: false, error: validationError(validation.code, input.kind) };
  }

  const folder = cloudinaryFolder(input.kind, input.profileId);
  const publicId = crypto.randomUUID();
  const resourceType: "image" | "video" = input.kind === "video" ? "video" : "image";

  let cloudinaryResult: CloudinaryUploadResult;
  try {
    if (input.kind === "video") {
      cloudinaryResult = await uploadVideoAsset({
        bytes: input.bytes,
        mimeType: input.mime,
        folder,
        publicId,
        userId: input.userId,
        kind: input.kind,
        sizeBytes: input.bytes.length,
      });
    } else {
      cloudinaryResult = await uploadImage({
        bytes: input.bytes,
        mimeType: input.mime,
        folder,
        publicId,
        userId: input.userId,
        kind: input.kind,
        sizeBytes: input.bytes.length,
      });
    }
  } catch (err) {
    log.warn("cloudinary.upload.failed", { kind: input.kind, err: err instanceof Error ? err.message : String(err) });
    const error = err instanceof DomainError
      ? err
      : new DomainError("cloudinary_upload_failed", 500, "Cloudinary upload failed", "Upload failed. Please try again.");
    return { ok: false, error };
  }

  try {
    if (input.kind === "photo") {
      const oldDocs = await candidateProfilesRepository.listDocuments(input.profileId);
      const oldPhoto = oldDocs.find((d) => d.kind === "photo");
      const oldPublicId = oldPhoto?.cloudinary_public_id ?? null;

      const doc = await candidateProfilesRepository.createDocument({
        profileId: input.profileId,
        kind: "photo",
        storageKey: null,
        originalFilename: input.filename ?? null,
        mimeType: input.mime,
        sizeBytes: input.bytes.length,
        acl: "public-read",
        cloudinaryPublicId: cloudinaryResult.publicId,
        cloudinaryUrl: cloudinaryResult.cdnUrl,
      });

      if (oldPublicId) {
        await deleteCloudinaryAsset(oldPublicId, "image");
      }

      log.info("media.photo.uploaded", { userId: input.userId, documentId: doc.id, publicId: cloudinaryResult.publicId });
      return { ok: true, cloudinary: { publicId: cloudinaryResult.publicId, cdnUrl: cloudinaryResult.cdnUrl }, documentId: doc.id };
    }

    if (input.kind === "logo") {
      const employerProfile = await employerProfilesRepository.findByUserId(input.userId);
      const oldPublicId = employerProfile?.logo_cloudinary_public_id ?? null;

      await employerProfilesRepository.updateLogo(input.profileId, {
        cloudinaryPublicId: cloudinaryResult.publicId,
        cloudinaryUrl: cloudinaryResult.cdnUrl,
      });

      if (oldPublicId) {
        await deleteCloudinaryAsset(oldPublicId, "image");
      }

      log.info("media.logo.uploaded", { userId: input.userId, publicId: cloudinaryResult.publicId });
      return { ok: true, cloudinary: { publicId: cloudinaryResult.publicId, cdnUrl: cloudinaryResult.cdnUrl } };
    }

    const video = await candidateProfilesRepository.createVideo({
      profileId: input.profileId,
      kind: input.videoKind ?? "introduction",
      storageKey: null,
      language: input.language ?? "en",
      durationSeconds: input.durationSeconds ?? null,
      sizeBytes: input.bytes.length,
      cloudinaryPublicId: cloudinaryResult.publicId,
      cloudinaryUrl: cloudinaryResult.cdnUrl,
    });

    log.info("media.video.uploaded", { userId: input.userId, videoId: video.id, publicId: cloudinaryResult.publicId });
    return { ok: true, cloudinary: { publicId: cloudinaryResult.publicId, cdnUrl: cloudinaryResult.cdnUrl }, documentId: video.id };
  } catch (dbErr) {
    log.warn("db.persist.failed", {
      kind: input.kind,
      publicId: cloudinaryResult.publicId,
      err: dbErr instanceof Error ? dbErr.message : String(dbErr),
    });
    await deleteCloudinaryAsset(cloudinaryResult.publicId, resourceType);
    const error = dbErr instanceof DomainError
      ? dbErr
      : new DomainError("db_persist_failed", 500, "DB persist failed", "Failed to save upload. Please try again.");
    return { ok: false, error };
  }
}

async function uploadToSupabase(input: UploadMediaInput): Promise<UploadMediaResult> {
  try {
    const result = await uploadCandidateDocument(
      input.userId,
      input.kind as DocumentKind,
      input.bytes,
      input.mime,
      input.filename,
      input.profileId,
    );
    return { ok: true, storage: { storageKey: result.storageKey }, documentId: result.documentId };
  } catch (err) {
    log.warn("storage.upload.failed", { kind: input.kind, err: err instanceof Error ? err.message : String(err) });
    const error = err instanceof DomainError
      ? err
      : new DomainError("storage_upload_failed", 500, "Storage upload failed", "Upload failed. Please try again.");
    return { ok: false, error };
  }
}

export async function uploadMedia(input: UploadMediaInput): Promise<UploadMediaResult> {
  if (CLOUDINARY_KINDS.has(input.kind)) {
    return uploadToCloudinary(input);
  }
  return uploadToSupabase(input);
}