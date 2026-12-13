import { ErrForbidden } from "../errors";
import type { Principal, Role } from "./principal";
import { requireAuth } from "./require-auth";

export async function requireRole(role: Role): Promise<Principal> {
  const principal = await requireAuth();
  if (!principal.roles.includes(role)) {
    throw ErrForbidden;
  }
  return principal;
}