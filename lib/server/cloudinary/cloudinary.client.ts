import { v2 as cloudinary } from "cloudinary";
import { DomainError } from "@/lib/server/errors";
import { log } from "@/lib/server/logger";

let configured = false;

export function getCloudinaryClient(): typeof cloudinary {
  if (configured) return cloudinary;

  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;

  log.info("cloudinary.client.init", {
    hasCloudName: !!cloudName,
    hasApiKey: !!apiKey,
    hasApiSecret: !!apiSecret,
    cloudName: cloudName ?? null,
  });

  if (!cloudName || !apiKey || !apiSecret) {
    log.error("cloudinary.client.not_configured", {
      hasCloudName: !!cloudName,
      hasApiKey: !!apiKey,
      hasApiSecret: !!apiSecret,
    });
    throw new DomainError(
      "cloudinary_not_configured",
      503,
      "Cloudinary not configured",
      "CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET are required for media uploads.",
    );
  }

  try {
    cloudinary.config({
      cloud_name: cloudName,
      api_key: apiKey,
      api_secret: apiSecret,
      secure: true,
    });
    configured = true;
    log.info("cloudinary.client.configured", { cloudName });
  } catch (err) {
    log.error("cloudinary.client.init_failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    throw new DomainError(
      "cloudinary_init_failed",
      500,
      "Cloudinary initialization failed",
      err instanceof Error ? err.message : String(err),
    );
  }

  return cloudinary;
}

export function __resetCloudinaryClient(): void {
  configured = false;
}