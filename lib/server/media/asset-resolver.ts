import { createSignedUrl, type BucketName } from "@/lib/server/storage";
import { DomainError } from "@/lib/server/errors";

export interface ResolveAssetInput {
  cloudinaryUrl: string | null;
  storageKey: string | null;
  bucket?: BucketName;
  expiresInSeconds?: number;
}

export async function resolveAssetUrl(input: ResolveAssetInput): Promise<string> {
  if (input.cloudinaryUrl) {
    return input.cloudinaryUrl;
  }
  if (input.storageKey && input.bucket) {
    return createSignedUrl(input.bucket, input.storageKey, input.expiresInSeconds ?? 3600);
  }
  throw new DomainError(
    "asset_not_found",
    404,
    "Asset not found",
    "No cloudinary_url or storage_key available for this asset.",
  );
}

export function resolvePhotoUrl(cloudinaryUrl: string | null, profileId: string): string | null {
  if (cloudinaryUrl) {
    return cloudinaryUrl;
  }
  return `/media/photos/${profileId}`;
}

export function resolveLogoUrl(
  cloudinaryUrl: string | null,
  storageKey: string | null,
  employerId: string,
): string | null {
  if (cloudinaryUrl) {
    return cloudinaryUrl;
  }
  if (storageKey) {
    return `/media/logos/${employerId}`;
  }
  return null;
}