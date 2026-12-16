import { createClerkClient, type ClerkClient } from "@clerk/backend";
import { clerkConfigured } from "@/lib/config";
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
export async function provisionRoleMetadata(clerkUserId: string, role: string): Promise<void> {
  const client = getClerkBackend();
  await client.users.updateUserMetadata(clerkUserId, {
    publicMetadata: { role },
  });
  log.info("clerk.role.metadata.updated", { clerkUserId, role });
}

export async function syncRoleMetadataBestEffort(clerkUserId: string, role: string): Promise<void> {
  try {
    await provisionRoleMetadata(clerkUserId, role);
  } catch (err) {
    log.warn("clerk.role.metadata.update.failed", {
      clerkUserId,
      role,
      err: err instanceof Error ? err.message : String(err),
    });
  }
}
export async function syncVerificationMetadataBestEffort(
  clerkUserId: string,
  verificationStatus: "pending" | "approved" | "rejected",
): Promise<void> {
  try {
    const client = getClerkBackend();
    await client.users.updateUserMetadata(clerkUserId, {
      publicMetadata: { verificationStatus },
    });
    log.info("clerk.verification.metadata.updated", { clerkUserId, verificationStatus });
  } catch (err) {
    log.warn("clerk.verification.metadata.sync_failed", {
      clerkUserId,
      verificationStatus,
      err: err instanceof Error ? err.message : String(err),
    });
  }
}
export async function resolveClerkAccountUrl(): Promise<string | null> {
  if (!clerkConfigured) return null;
  try {
    const frontendApiUrl = process.env.NEXT_PUBLIC_CLERK_JS_URL;
    if (!frontendApiUrl) return null;
    return `${frontendApiUrl}/user`;
  } catch (err) {
    log.warn("candidate.settings.clerk_url_failed", {
      err: err instanceof Error ? err.message : String(err),
    });
    return null;
  }
}