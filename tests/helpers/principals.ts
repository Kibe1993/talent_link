import type { FakePool } from "./mock-pool";

export interface PrincipalSeed {
  userId: string;
  clerkUserId: string;
  email: string | null;
  roles: string[];
  status?: string;
}

export function employerPrincipal(overrides: Partial<PrincipalSeed> = {}): PrincipalSeed {
  return {
    userId: "00000000-0000-0000-0000-000000000001",
    clerkUserId: "user_employer_1",
    email: "employer@example.com",
    roles: ["employer"],
    status: "active",
    ...overrides,
  };
}

export function candidatePrincipal(overrides: Partial<PrincipalSeed> = {}): PrincipalSeed {
  return {
    userId: "00000000-0000-0000-0000-000000000002",
    clerkUserId: "user_candidate_1",
    email: "candidate@example.com",
    roles: ["candidate"],
    status: "active",
    ...overrides,
  };
}

export function adminPrincipal(overrides: Partial<PrincipalSeed> = {}): PrincipalSeed {
  return {
    userId: "00000000-0000-0000-0000-000000000003",
    clerkUserId: "user_admin_1",
    email: "admin@example.com",
    roles: ["admin"],
    status: "active",
    ...overrides,
  };
}

export function staffPrincipal(overrides: Partial<PrincipalSeed> = {}): PrincipalSeed {
  return {
    userId: "00000000-0000-0000-0000-000000000004",
    clerkUserId: "user_staff_1",
    email: "staff@example.com",
    roles: ["staff"],
    status: "active",
    ...overrides,
  };
}

export interface ClerkSession {
  userId: string | null;
}

export interface ClerkUser {
  id: string;
  emailAddresses?: { emailAddress: string }[];
  publicMetadata?: Record<string, unknown>;
}

export function clerkSession(clerkUserId: string | null): ClerkSession {
  return { userId: clerkUserId };
}

export function clerkUser(seed: PrincipalSeed): ClerkUser {
  return {
    id: seed.clerkUserId,
    emailAddresses: seed.email ? [{ emailAddress: seed.email }] : [],
    publicMetadata:
      seed.roles.includes("admin") ? { adminRole: "admin" } : {},
  };
}

export function seedPrincipalQueries(pool: FakePool, seed: PrincipalSeed): void {
  pool.when("INSERT INTO users", () => [
    { id: seed.userId, status: seed.status ?? "active" },
  ]);
  pool.when(
    "SELECT role FROM user_roles",
    () => seed.roles.map((role) => ({ role })),
  );
}