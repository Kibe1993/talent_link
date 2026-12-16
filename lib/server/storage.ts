import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { DomainError } from "./errors";
import { log } from "./logger";

export type BucketName = "resumes" | "candidate-photos" | "certificates" | "national-ids" | "videos";

export interface UploadResult {
  storageKey: string;
}

let client: SupabaseClient | null = null;

function getClient(): SupabaseClient {
  if (client) return client;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceRoleKey) {
    throw new DomainError(
      "storage_not_configured",
      503,
      "Storage not configured",
      "NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required for file storage.",
    );
  }

  client = createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client;
}

export function buildStorageKey(profileId: string, kind: string, ext: string): string {
  const uuid = crypto.randomUUID();
  return `${profileId}/${kind}/${uuid}.${ext}`;
}

export async function uploadFile(
  bucket: BucketName,
  key: string,
  bytes: Buffer | Uint8Array,
  mimeType: string,
): Promise<UploadResult> {
  const supabase = getClient();

  const { error } = await supabase.storage
    .from(bucket)
    .upload(key, bytes, { contentType: mimeType, upsert: false });

  if (error) {
    if (error.message.toLowerCase().includes("bucket") || error.message.toLowerCase().includes("not found")) {
      log.warn("storage.bucket_missing", { bucket, error: error.message, attemptingCreate: true });
      try {
        const { error: createError } = await supabase.storage.createBucket(bucket, {
          public: bucket === "candidate-photos",
        });
        if (!createError) {
          log.info("storage.bucket_created", { bucket });
          const { error: retryError } = await supabase.storage
            .from(bucket)
            .upload(key, bytes, { contentType: mimeType, upsert: false });
          if (!retryError) {
            log.info("storage.upload.completed", { bucket, key, mimeType });
            return { storageKey: key };
          }
          log.warn("storage.upload.retry_failed", { bucket, key, error: retryError.message });
          throw new DomainError("storage_upload_failed", 500, "Storage upload failed", retryError.message);
        }
        log.warn("storage.bucket_create_failed", { bucket, error: createError.message });
      } catch (createErr) {
        log.warn("storage.bucket_create_exception", { bucket, err: createErr instanceof Error ? createErr.message : String(createErr) });
      }
    }

    log.warn("storage.upload.failed", { bucket, key, error: error.message });
    throw new DomainError(
      "storage_upload_failed",
      500,
      "Storage upload failed",
      error.message,
    );
  }

  log.info("storage.upload.completed", { bucket, key, mimeType });
  return { storageKey: key };
}

export async function createSignedUrl(
  bucket: BucketName,
  key: string,
  expiresInSeconds: number = 3600,
): Promise<string> {
  const supabase = getClient();
  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUrl(key, expiresInSeconds);

  if (error || !data?.signedUrl) {
    log.warn("storage.signed_url.failed", { bucket, key, error: error?.message ?? "no URL" });
    throw new DomainError(
      "storage_signed_url_failed",
      500,
      "Signed URL generation failed",
      error?.message ?? "No signed URL returned",
    );
  }

  return data.signedUrl;
}

export async function deleteFile(bucket: BucketName, key: string): Promise<void> {
  const supabase = getClient();
  const { error } = await supabase.storage.from(bucket).remove([key]);

  if (error) {
    log.warn("storage.delete.failed", { bucket, key, error: error.message });
    throw new DomainError(
      "storage_delete_failed",
      500,
      "Storage delete failed",
      error.message,
    );
  }

  log.info("storage.delete.completed", { bucket, key });
}

export function isPublicBucket(bucket: BucketName): boolean {
  return bucket === "candidate-photos";
}

export function aclForBucket(bucket: BucketName): "private" | "public-read" | "admin-only" {
  if (bucket === "candidate-photos") return "public-read";
  if (bucket === "national-ids") return "admin-only";
  return "private";
}

export function getPublicUrl(bucket: BucketName, key: string): string {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) {
    throw new DomainError(
      "storage_not_configured",
      503,
      "Storage not configured",
      "NEXT_PUBLIC_SUPABASE_URL is required for public URL generation.",
    );
  }
  return `${url}/storage/v1/object/public/${bucket}/${key}`;
}

export function bucketForDocumentKind(kind: string): BucketName | null {
  switch (kind) {
    case "resume": return "resumes";
    case "photo": return "candidate-photos";
    case "certificate": return "certificates";
    case "national-id": return "national-ids";
    default: return null;
  }
}

export function __resetStorageClient(): void {
  client = null;
}