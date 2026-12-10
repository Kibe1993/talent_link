import type { currentUser } from "@clerk/nextjs/server";
import { resolveAdminStatus, type AdminSource } from "@/lib/server/auth/admin-status";

export type AdminRoleSource = AdminSource | "default_false";

export type AdminMetadataResolution =
  | { definitive: true; isAdmin: boolean }
  | { definitive: false };

export function resolveAdminFromMetadata(
  clerkUser: Awaited<ReturnType<typeof currentUser>> | null,
): AdminMetadataResolution {
  const status = resolveAdminStatus(clerkUser, null);
  if (status.kind === "admin") return { definitive: true, isAdmin: true };
  if (status.kind === "not_admin") return { definitive: true, isAdmin: false };
  return { definitive: false };
}