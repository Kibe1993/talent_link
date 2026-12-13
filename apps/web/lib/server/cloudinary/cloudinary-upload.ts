import { getCloudinaryClient } from "./cloudinary.client";
import { DomainError } from "@/lib/server/errors";
import { log } from "@/lib/server/logger";

export interface UploadImageInput {
  bytes: Buffer | Uint8Array;
  mimeType: string;
  folder: string;
  publicId: string;
  userId: string;
  kind: string;
  sizeBytes: number;
}

export interface UploadVideoInput {
  bytes: Buffer | Uint8Array;
  mimeType: string;
  folder: string;
  publicId: string;
  userId: string;
  kind: string;
  sizeBytes: number;
}

export interface CloudinaryUploadResult {
  publicId: string;
  cdnUrl: string;
}

interface UploadStreamOptions {
  resource_type: "image" | "video";
  folder: string;
  public_id: string;
  overwrite: boolean;
}

function uploadFromBuffer(
  bytes: Buffer | Uint8Array,
  options: UploadStreamOptions,
): Promise<CloudinaryUploadResult> {
  const client = getCloudinaryClient();
  const buf = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes);
  return new Promise((resolve, reject) => {
    const stream = client.uploader.upload_stream(options, (err, result) => {
      if (err || !result) {
        reject(err ?? new Error("Cloudinary upload returned no result"));
        return;
      }
      resolve({ publicId: result.public_id, cdnUrl: result.secure_url });
    });
    stream.end(buf);
  });
}

export async function uploadImage(input: UploadImageInput): Promise<CloudinaryUploadResult> {
  log.info("cloudinary.upload.started", {
    userId: input.userId,
    kind: input.kind,
    sizeBytes: input.sizeBytes,
    folder: input.folder,
  });

  try {
    const result = await uploadFromBuffer(input.bytes, {
      resource_type: "image",
      folder: input.folder,
      public_id: input.publicId,
      overwrite: true,
    });
    log.info("cloudinary.upload.completed", {
      userId: input.userId,
      kind: input.kind,
      publicId: result.publicId,
      sizeBytes: input.sizeBytes,
    });
    return result;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    log.error("cloudinary.upload.failed", {
      userId: input.userId,
      kind: input.kind,
      sizeBytes: input.sizeBytes,
      err: message,
    });
    throw new DomainError("cloudinary_upload_failed", 500, "Cloudinary upload failed", message);
  }
}

export async function uploadVideoAsset(input: UploadVideoInput): Promise<CloudinaryUploadResult> {
  log.info("cloudinary.upload.started", {
    userId: input.userId,
    kind: input.kind,
    sizeBytes: input.sizeBytes,
    folder: input.folder,
  });

  try {
    const result = await uploadFromBuffer(input.bytes, {
      resource_type: "video",
      folder: input.folder,
      public_id: input.publicId,
      overwrite: true,
    });
    log.info("cloudinary.upload.completed", {
      userId: input.userId,
      kind: input.kind,
      publicId: result.publicId,
      sizeBytes: input.sizeBytes,
    });
    return result;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    log.error("cloudinary.upload.failed", {
      userId: input.userId,
      kind: input.kind,
      sizeBytes: input.sizeBytes,
      err: message,
    });
    throw new DomainError("cloudinary_upload_failed", 500, "Cloudinary upload failed", message);
  }
}

export async function deleteCloudinaryAsset(publicId: string, resourceType: "image" | "video"): Promise<void> {
  try {
    const client = getCloudinaryClient();
    await client.uploader.destroy(publicId, { resource_type: resourceType });
  } catch (err) {
    log.warn("cloudinary.delete.failed", {
      publicId,
      err: err instanceof Error ? err.message : String(err),
    });
  }
}