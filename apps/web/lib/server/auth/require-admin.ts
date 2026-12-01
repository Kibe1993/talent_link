import { currentUser } from "@clerk/nextjs/server";
import { ErrForbidden } from "../errors";
import { log } from "../logger";
import type { Principal } from "./principal";
import { requireAuth } from "./require-auth";

interface ClerkPublicMetadata {
  adminRole?: string;
}

export async function requireAdmin(): Promise<Principal> {
  const principal = await requireAuth();

  const clerkUser = await currentUser();
  const publicMetadata = clerkUser?.publicMetadata as ClerkPublicMetadata | undefined;
  const adminRole = publicMetadata?.adminRole;

  if (adminRole === "admin" || principal.roles.includes("admin")) {
    log.info("auth.admin.access.granted", { clerkUserId: principal.clerkUserId });
    return principal;
  }

  log.warn("auth.admin.access.denied", {
    clerkUserId: principal.clerkUserId,
    reason: "missing_role",
  });
  throw ErrForbidden;
}