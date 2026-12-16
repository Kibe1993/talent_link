import { currentUser } from "@clerk/nextjs/server";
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
      log.warn("auth.admin.access.denied", { reason: "db_unavailable" });
      throw ErrDatabaseUnavailable;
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