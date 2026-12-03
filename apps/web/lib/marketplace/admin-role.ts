import type { currentUser } from "@clerk/nextjs/server";

export type AdminRoleSource = "clerk_metadata" | "api_roles" | "default_false";

export type AdminMetadataResolution =
  | { definitive: true; isAdmin: boolean }
  | { definitive: false };

export function resolveAdminFromMetadata(
  clerkUser: Awaited<ReturnType<typeof currentUser>> | null,
): AdminMetadataResolution {
  if (clerkUser === null) return { definitive: false };
  const metadata = (clerkUser as { publicMetadata?: unknown }).publicMetadata;
  if (typeof metadata !== "object" || metadata === null) return { definitive: false };
  const role = (metadata as { role?: unknown }).role;
  if (role === "admin") return { definitive: true, isAdmin: true };
  if (role === "not_admin") return { definitive: true, isAdmin: false };
  const adminRole = (metadata as { adminRole?: unknown }).adminRole;
  if (adminRole === "admin") return { definitive: true, isAdmin: true };
  if (adminRole === "not_admin") return { definitive: true, isAdmin: false };
  return { definitive: false };
}