import type { currentUser } from "@clerk/nextjs/server";
import type { Principal } from "./principal";

export type AdminSource = "clerk_metadata_role" | "clerk_metadata_admin_role" | "db_user_roles";

export type AdminStatus =
  | { kind: "admin"; source: AdminSource }
  | { kind: "not_admin"; source: AdminSource }
  | { kind: "indeterminate"; reason: "no_clerk_user" | "no_metadata" | "db_unavailable" };

interface ClerkPublicMetadata {
  role?: unknown;
  adminRole?: unknown;
}

function readMetadata(
  clerkUser: Awaited<ReturnType<typeof currentUser>> | null,
): ClerkPublicMetadata | null {
  if (clerkUser === null) return null;
  const metadata = (clerkUser as { publicMetadata?: unknown }).publicMetadata;
  if (typeof metadata !== "object" || metadata === null) return null;
  return metadata as ClerkPublicMetadata;
}

export function resolveAdminStatus(
  clerkUser: Awaited<ReturnType<typeof currentUser>> | null,
  principal?: Principal | null,
): AdminStatus {
  const metadata = readMetadata(clerkUser);
  if (!metadata) {
    if (principal && principal.roles.includes("admin")) {
      return { kind: "admin", source: "db_user_roles" };
    }
    if (principal) {
      return { kind: "not_admin", source: "db_user_roles" };
    }
    return { kind: "indeterminate", reason: "no_clerk_user" };
  }

  if (metadata.role === "admin") return { kind: "admin", source: "clerk_metadata_role" };
  if (metadata.role === "not_admin") return { kind: "not_admin", source: "clerk_metadata_role" };

  if (metadata.adminRole === "admin") return { kind: "admin", source: "clerk_metadata_admin_role" };
  if (metadata.adminRole === "not_admin") return { kind: "not_admin", source: "clerk_metadata_admin_role" };

  if (principal) {
    if (principal.roles.includes("admin")) {
      return { kind: "admin", source: "db_user_roles" };
    }
    return { kind: "not_admin", source: "db_user_roles" };
  }

  return { kind: "indeterminate", reason: "no_metadata" };
}

export function isAdminStatus(status: AdminStatus): boolean {
  return status.kind === "admin";
}