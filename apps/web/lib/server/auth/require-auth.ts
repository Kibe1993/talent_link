import { buildPrincipal, type Principal } from "./principal";

export type { Principal };

export async function requireAuth(): Promise<Principal> {
  return buildPrincipal();
}