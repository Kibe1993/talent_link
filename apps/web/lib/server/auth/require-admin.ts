import { auth, currentUser } from "@clerk/nextjs/server";
import { ErrForbidden, ErrDatabaseUnavailable } from "../errors";
import { log } from "../logger";
import type { Principal } from "./principal";
import { requireAuth } from "./require-auth";
import { resolveAdminStatus } from "./admin-status";

export async function requireAdmin(): Promise<Principal> {
  let principal: Principal;
  try {
    principal = await requireAuth();
  } catch (err) {
    if (err === ErrDatabaseUnavailable || (err instanceof Error && err.message === "The database could not be reached.")) {
      const session = await auth();
      if (!session.userId) throw ErrForbidden;
      const clerkUser = await currentUser();
      const status = resolveAdminStatus(clerkUser, null);
      if (status.kind === "admin") {
        log.info("auth.admin.access.granted", { clerkUserId: session.userId, source: status.source, fallback: "metadata_only" });
        return {
          userId: session.userId,
          clerkUserId: session.userId,
          email: clerkUser?.emailAddresses?.[0]?.emailAddress ?? null,
          roles: ["admin"],
        };
      }
      log.warn("auth.admin.access.denied", {
        clerkUserId: session.userId,
        reason: status.kind === "indeterminate" ? status.reason : "missing_role",
        fallback: "metadata_only",
      });
      throw ErrForbidden;
    }
    throw err;
  }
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