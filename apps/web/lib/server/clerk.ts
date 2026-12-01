import { createClerkClient, type ClerkClient } from "@clerk/backend";
import { log } from "./logger";

let clerkClient: ClerkClient | null = null;

export function getClerkBackend(): ClerkClient {
  if (clerkClient) return clerkClient;
  const secretKey = process.env.CLERK_SECRET_KEY;
  if (!secretKey) {
    throw new Error("CLERK_SECRET_KEY is required for server-side Clerk operations");
  }
  clerkClient = createClerkClient({ secretKey });
  return clerkClient;
}

export async function provisionAdminMetadata(clerkUserId: string, adminRole: string): Promise<void> {
  const client = getClerkBackend();
  await client.users.updateUserMetadata(clerkUserId, {
    publicMetadata: { adminRole },
  });
  log.info("clerk.metadata.updated", { clerkUserId, adminRole });
}

export async function syncAdminMetadataBestEffort(clerkUserId: string, adminRole: string): Promise<void> {
  try {
    await provisionAdminMetadata(clerkUserId, adminRole);
  } catch (err) {
    log.warn("clerk.metadata.update.failed", {
      clerkUserId,
      adminRole,
      err: err instanceof Error ? err.message : String(err),
    });
  }
}