import { uploadFile, deleteFile, buildStorageKey, aclForBucket, type BucketName } from "./storage";
import { candidateProfilesRepository } from "./repositories/candidate-profiles.repository";
import { log } from "./logger";
import { DomainError } from "./errors";

export type DocumentKind = "resume" | "photo" | "certificate" | "national-id" | "video";

export const VIDEO_MAX_BYTES = parseInt(process.env.VIDEO_MAX_BYTES ?? "150000000", 10);

export interface FileValidationSuccess {
  ok: true;
  ext: string;
  bucket: BucketName;
  acl: "private" | "public-read" | "admin-only";
}

export interface FileValidationFailure {
  ok: false;
  code: "invalid_type" | "too_large" | "empty";
}

export type FileValidationResult = FileValidationSuccess | FileValidationFailure;

const LIMITS: Record<DocumentKind, { maxBytes: number; bucket: BucketName }> = {
  resume: { maxBytes: 5_000_000, bucket: "resumes" },
  photo: { maxBytes: 2_000_000, bucket: "candidate-photos" },
  certificate: { maxBytes: 5_000_000, bucket: "certificates" },
  "national-id": { maxBytes: 5_000_000, bucket: "national-ids" },
  video: { maxBytes: VIDEO_MAX_BYTES, bucket: "videos" },
};

interface TypeCheck {
  mime: string;
  ext: string;
  check: (bytes: Buffer) => boolean;
}

const TYPE_CHECKS: Record<DocumentKind, TypeCheck[]> = {
  resume: [
    { mime: "application/pdf", ext: "pdf", check: (b) => b.length >= 5 && b.subarray(0, 4).toString() === "%PDF" },
  ],
  photo: [
    { mime: "image/jpeg", ext: "jpg", check: (b) => b.length >= 2 && b[0] === 0xff && b[1] === 0xd8 },
    { mime: "image/png", ext: "png", check: (b) => b.length >= 4 && b.subarray(0, 4).toString("hex") === "89504e47" },
    { mime: "image/webp", ext: "webp", check: (b) => b.length >= 12 && b.subarray(0, 4).toString() === "RIFF" && b.subarray(8, 12).toString() === "WEBP" },
  ],
  certificate: [
    { mime: "application/pdf", ext: "pdf", check: (b) => b.length >= 5 && b.subarray(0, 4).toString() === "%PDF" },
    { mime: "image/jpeg", ext: "jpg", check: (b) => b.length >= 2 && b[0] === 0xff && b[1] === 0xd8 },
  ],
  "national-id": [
    { mime: "image/jpeg", ext: "jpg", check: (b) => b.length >= 2 && b[0] === 0xff && b[1] === 0xd8 },
    { mime: "image/png", ext: "png", check: (b) => b.length >= 4 && b.subarray(0, 4).toString("hex") === "89504e47" },
  ],
  video: [
    { mime: "video/mp4", ext: "mp4", check: (b) => b.length >= 12 && b.subarray(4, 8).toString() === "ftyp" },
    { mime: "video/webm", ext: "webm", check: (b) => b.length >= 4 && b.subarray(0, 4).toString("hex") === "1a45dfa3" },
  ],
};

const BLOCKED_EXTENSIONS = new Set([".exe", ".bat", ".cmd", ".sh", ".js", ".html", ".svg", ".dll", ".so"]);

export function validateFile(kind: DocumentKind, bytes: Buffer, mime: string, filename?: string): FileValidationResult {
  if (filename) {
    const dotIndex = filename.lastIndexOf(".");
    if (dotIndex >= 0) {
      const ext = filename.slice(dotIndex).toLowerCase();
      if (BLOCKED_EXTENSIONS.has(ext)) {
        return { ok: false, code: "invalid_type" };
      }
    }
  }

  if (bytes.length === 0) {
    return { ok: false, code: "empty" };
  }

  const { maxBytes, bucket } = LIMITS[kind];
  if (bytes.length > maxBytes) {
    return { ok: false, code: "too_large" };
  }

  const checks = TYPE_CHECKS[kind];
  for (const check of checks) {
    if (check.mime === mime && check.check(bytes)) {
      return { ok: true, ext: check.ext, bucket, acl: aclForBucket(bucket) };
    }
  }

  return { ok: false, code: "invalid_type" };
}

export interface UploadDocumentResult {
  storageKey: string;
  documentId: string;
}

export async function uploadCandidateDocument(
  userId: string,
  kind: DocumentKind,
  bytes: Buffer,
  mime: string,
  filename?: string,
  profileId?: string,
): Promise<UploadDocumentResult> {
  if (kind === "photo") {
    throw new DomainError(
      "invalid_upload_kind",
      400,
      "Photo uploads must use uploadMedia()",
      "The photo kind is routed to Cloudinary via uploadMedia(), not uploadCandidateDocument().",
    );
  }

  const validation = validateFile(kind, bytes, mime, filename);
  if (!validation.ok) {
    throw new DomainError(
      validation.code === "too_large" ? "file_too_large" : "file_invalid_type",
      400,
      "File validation failed",
      `Kind: ${kind}, code: ${validation.code}`,
    );
  }

  let resolvedProfileId: string;
  if (profileId) {
    resolvedProfileId = profileId;
  } else {
    const profile = await candidateProfilesRepository.findByUserId(userId);
    if (!profile) {
      throw new DomainError(
        "candidate_profile_not_found",
        404,
        "Candidate profile not found",
        `No candidate profile for user ${userId}`,
      );
    }
    resolvedProfileId = profile.id;
  }

  const storageKey = buildStorageKey(resolvedProfileId, kind, validation.ext);
  let uploadSucceeded = false;

  try {
    await uploadFile(validation.bucket, storageKey, bytes, mime);
    uploadSucceeded = true;

    const doc = await candidateProfilesRepository.createDocument({
      profileId: resolvedProfileId,
      kind,
      storageKey,
      originalFilename: filename ?? null,
      mimeType: mime,
      sizeBytes: bytes.length,
      acl: validation.acl,
      cloudinaryPublicId: null,
      cloudinaryUrl: null,
    });

    return { storageKey, documentId: doc.id };
  } catch (err) {
    if (uploadSucceeded) {
      try {
        await deleteFile(validation.bucket, storageKey);
      } catch (cleanupErr) {
        log.warn("storage.cleanup.failed", {
          bucket: validation.bucket,
          key: storageKey,
          err: cleanupErr instanceof Error ? cleanupErr.message : String(cleanupErr),
        });
      }
    }
    throw err;
  }
}