import { buildPrincipal, getSessionUserId, type Principal } from "./principal";

export async function optionalAuth(): Promise<Principal | null> {
  const clerkUserId = await getSessionUserId();
  if (!clerkUserId) {
    return null;
  }
  return buildPrincipal();
}