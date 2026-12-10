import { currentUser } from "@clerk/nextjs/server";
import { ErrForbidden } from "../errors";
import { log } from "../logger";
import type { Principal } from "./principal";
import { requireAuth } from "./require-auth";
import { resolveAdminStatus } from "./admin-status";

export async function requireAdmin(): Promise<Principal> {
  const principal = await requireAuth();
  const clerkUser = await currentUser();
  const status = resolveAdminStatus(clerkUser, principal);

  if (status.kind === "admin") {
    log.info("auth.admin.access.granted", { clerkUserId: principal.clerkUserId });
    return principal;
  }

  log.warn("auth.admin.access.denied", {
    clerkUserId: principal.clerkUserId,
    reason: status.kind === "indeterminate" ? status.reason : "missing_role",
  });
  throw ErrForbidden;
}