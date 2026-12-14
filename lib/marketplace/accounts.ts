import type { Membership, Role, SessionUser, User, Viewer } from "./types";

export function dashboardPath(account: Role) {
  return account === "candidate" ? "/candidate/dashboard" : "/employer/dashboard";
}

export function isAccount(value: string): value is Role {
  return value === "candidate" || value === "employer";
}

export function migrateUser(user: User) {
  const legacy = user.role === "candidate" || user.role === "employer" ? user.role : null;
  if (!Array.isArray(user.memberships)) {
    user.memberships = legacy
      ? [
          {
            id: `legacy-${user.id}-${legacy}`,
            accountType: legacy,
            status: "active",
            createdAt: user.createdAt,
          },
        ]
      : [];
    user.activeAccount = legacy;
    user.accountReview = false;
    return;
  }

  user.memberships = user.memberships.filter(validMembership);
  const known = new Set(user.memberships.map((item) => item.accountType));
  user.accountReview = user.memberships.length > 0 && Boolean(legacy && !known.has(legacy));
  const active = user.memberships.filter((item) => item.status === "active").map((item) => item.accountType);
  if (!user.activeAccount || !active.includes(user.activeAccount)) {
    user.activeAccount = active[0] ?? null;
  }
}

function validMembership(item: Membership) {
  return (
    Boolean(item) &&
    (item.accountType === "candidate" || item.accountType === "employer") &&
    (item.status === "active" || item.status === "inactive") &&
    typeof item.id === "string" &&
    typeof item.createdAt === "string"
  );
}

export function sessionFrom(user: User): SessionUser {
  const memberships = user.memberships.filter((item) => item.status === "active").map((item) => item.accountType);
  const role = user.activeAccount ?? user.role ?? null;
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role,
    memberships,
    accountReview: Boolean(user.accountReview),
  };
}

export function requireCandidate(viewer: Viewer | null) {
  if (!viewer) {
    return { ok: false as const, reason: "signed-out" as const };
  }
  if (!viewer.memberships.includes("candidate")) {
    return { ok: false as const, reason: "missing" as const };
  }
  if (viewer.role !== "candidate") {
    return { ok: false as const, reason: "other-account" as const };
  }
  return { ok: true as const };
}

export async function requireCandidateAsync(viewer: Viewer | null): Promise<{ ok: true } | { ok: false; reason: string }> {
  const result = requireCandidate(viewer);
  if (result.ok) return result;
  if (result.reason === "missing" && viewer) {
    try {
      const { getSupabaseUserId } = await import("./queries");
      const { userRolesRepository } = await import("@/lib/server/repositories/user-roles.repository");
      const supabaseUserId = await getSupabaseUserId();
      if (supabaseUserId) {
        const dbRoles = await userRolesRepository.findByUserId(supabaseUserId);
        if (dbRoles.includes("candidate")) {
          return { ok: true };
        }
      }
    } catch {
      // fall through to original result
    }
  }
  return result;
}

export function requireEmployer(viewer: Viewer | null) {
  if (!viewer) {
    return { ok: false as const, reason: "signed-out" as const };
  }
  if (!viewer.memberships.includes("employer")) {
    return { ok: false as const, reason: "missing" as const };
  }
  if (viewer.role !== "employer") {
    return { ok: false as const, reason: "other-account" as const };
  }
  return { ok: true as const };
}

export function requireActiveSubscription(viewer: Viewer | null) {
  const employer = requireEmployer(viewer);
  if (!employer.ok) {
    return employer;
  }
  if (!viewer?.subscribed) {
    return { ok: false as const, reason: "subscription" as const };
  }
  return { ok: true as const };
}
export function accessRedirect(account: Role, reason: string): string {
  if (reason === "signed-out") return `/sign-in/${account}`;
  if (reason === "missing") return `/auth/${account}/continue`;
  const other: Role = account === "candidate" ? "employer" : "candidate";
  return dashboardPath(other);
}
