import { cache } from "react";

import { clerkConfigured } from "@/lib/config";
import { presentProfile, toCard } from "./access";
import { marketplace } from "./store";
import { readSessionUserId } from "./session";
import { computeCompletion } from "./completion";
import { resolveAdminFromMetadata } from "./admin-role";
import type { AdminRoleSource } from "./admin-role";
import type { TalentQuery, Viewer } from "./types";
import type {
  CandidateDashboardApiResponse,
  EmployerDashboardApiResponse,
  EmployerAnalyticsApiResponse,
  EmployerTrendsApiResponse,
  MeApiResponse,
} from "./api-client";
import { employersService, type TrendPeriod } from "@/lib/server/services/employers.service";
import { candidatesService } from "@/lib/server/services/candidates.service";
import { ErrValidation } from "@/lib/server/errors";

async function readRouteBestEffort(): Promise<string> {
  try {
    const { headers } = await import("next/headers");
    const h = await headers();
    return h.get("x-invoke-path") ?? h.get("referer") ?? "unknown";
  } catch {
    return "unknown";
  }
}

function describeClerkError(err: unknown): { errorName: string; status: number | null } {
  const errorName =
    err instanceof Error ? err.name : typeof err === "string" ? "string" : "unknown";
  let status: number | null = null;
  if (
    typeof err === "object" &&
    err !== null &&
    "status" in err &&
    typeof (err as { status: unknown }).status === "number" &&
    Number.isFinite((err as { status: number }).status)
  ) {
    status = (err as { status: number }).status;
  }
  return { errorName, status };
}

const CURRENT_USER_MAX_ATTEMPTS = 3;
const CURRENT_USER_BACKOFF_MS = [50, 100];

function isTransportError(err: unknown): boolean {
  if (err instanceof TypeError) return true;
  if (err instanceof Error && err.message.includes("fetch failed")) return true;
  return false;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export const getViewer = cache(async (): Promise<Viewer | null> => {
  if (clerkConfigured) {
    let stage: "auth" | "currentUser" | "syncClerk" = "auth";
    let attempts = 0;
    try {
      const { auth, currentUser } = await import("@clerk/nextjs/server");
      const { userId } = await auth();
      if (!userId) {
        return null;
      }
      stage = "currentUser";
      let clerkUser: Awaited<ReturnType<typeof currentUser>> = null;
      for (let attempt = 1; attempt <= CURRENT_USER_MAX_ATTEMPTS; attempt++) {
        attempts = attempt;
        try {
          clerkUser = await currentUser();
          break;
        } catch (err) {
          if (!isTransportError(err) || attempt === CURRENT_USER_MAX_ATTEMPTS) {
            throw err;
          }
          console.warn("viewer.lookup.retry", {
            stage,
            attempt,
            route: await readRouteBestEffort(),
            ...describeClerkError(err),
          });
          await sleep(CURRENT_USER_BACKOFF_MS[attempt - 1] ?? 100);
        }
      }
      const email = clerkUser?.primaryEmailAddress?.emailAddress ?? clerkUser?.emailAddresses[0]?.emailAddress ?? "";
      const name = clerkUser?.fullName || clerkUser?.firstName || email;
      stage = "syncClerk";
      const viewer = await marketplace.syncClerk({ clerkId: userId, email, name });
      if (!viewer) {
        const metadata = (clerkUser as { publicMetadata?: unknown } | null)?.publicMetadata;
        const metadataRole =
          typeof metadata === "object" && metadata !== null
            ? (metadata as { role?: unknown }).role
            : undefined;
        if (metadataRole === "employer" || metadataRole === "candidate") {
          return {
            id: userId,
            email,
            name,
            role: metadataRole,
            memberships: [metadataRole],
            accountReview: false,
            subscribed: false,
            plan: null,
            subscriptionExpiresAt: null,
            isAdmin: false,
          };
        }
        return null;
      }
      let isAdmin = false;
      let adminSource: AdminRoleSource = "default_false";
      const resolution = resolveAdminFromMetadata(clerkUser);
      if (resolution.definitive) {
        isAdmin = resolution.isAdmin;
        adminSource = "clerk_metadata";
      } else {
        const reason = clerkUser === null ? "current_user_null"
          : "adminRole" in ((clerkUser as { publicMetadata?: object }).publicMetadata ?? {})
            ? "metadata_malformed"
            : "metadata_absent";
        try { console.warn("viewer.admin.fallback", { reason, clerkUserId: userId }); } catch {}
        try {
          const { buildPrincipal } = await import("@/lib/server/auth/principal");
          const principal = await buildPrincipal();
          isAdmin = principal.roles.includes("admin");
          adminSource = "api_roles";
        } catch (err) {
          if (
            err !== null &&
            typeof err === "object" &&
            "code" in err &&
            (err as { code: unknown }).code === "database_unavailable"
          ) {
            const failureCategory =
              "failureCategory" in err
                ? (err as { failureCategory: unknown }).failureCategory
                : undefined;
            try {
              console.warn("viewer.admin.db_unavailable", { clerkUserId: userId, failureCategory });
            } catch {}
          }
          isAdmin = false;
          adminSource = "default_false";
        }
      }
      try { console.info("viewer.admin.resolved", { source: adminSource, isAdmin, clerkUserId: userId }); } catch {}
      return { ...viewer, isAdmin };
    } catch (err) {
      console.error(
        "viewer.lookup.failed",
        { stage, route: await readRouteBestEffort(), attempts: attempts || 1, ...describeClerkError(err) },
        err,
      );
      return null;
    }
  }

  const userId = await readSessionUserId();
  if (!userId) {
    return null;
  }
  const viewer = await marketplace.viewer(userId);
  if (!viewer) {
    return null;
  }
  return { ...viewer, isAdmin: false };
});

export async function searchTalent(query: TalentQuery) {
  const profiles = await marketplace.search(query);
  return profiles.map(toCard);
}

export async function talentProfile(id: string, viewer: Viewer | null) {
  const profile = await marketplace.profile(id);
  if (!profile || (!profile.visible && viewer?.id !== profile.userId)) {
    return null;
  }
  return presentProfile(profile, viewer);
}

export async function ownProfile(viewer: Viewer) {
  return marketplace.profileForUser(viewer.id);
}

export async function listTestimonies() {
  return marketplace.testimonies();
}

export async function listJobs() {
  return marketplace.jobs();
}
export async function candidateDashboardAggregate(viewer: Viewer): Promise<CandidateDashboardApiResponse> {
  const dashboard = await candidatesService.getDashboard(viewer.id);
  return dashboard as unknown as CandidateDashboardApiResponse;
}

interface EntitlementRow {
  unlocks_used?: number;
  unlock_limit?: number;
  expires_at?: Date | null;
  tier?: string;
}

function daysRemainingFrom(expiresAt: Date | null | undefined): number {
  if (!expiresAt) return 0;
  return Math.max(0, Math.ceil((expiresAt.getTime() - Date.now()) / (24 * 60 * 60 * 1000)));
}

function unlocksRemainingFrom(used: number, limit: number): number | null {
  if (limit === -1) return null;
  return Math.max(0, limit - used);
}

function mapEntitlementSummary(e: EntitlementRow | null | undefined) {
  if (!e || !e.tier) return null;
  return {
    tier: e.tier,
    status: "active",
    daysRemaining: daysRemainingFrom(e.expires_at),
    unlocksUsed: e.unlocks_used ?? 0,
    unlocksRemaining: unlocksRemainingFrom(e.unlocks_used ?? 0, e.unlock_limit ?? 0),
  };
}

function mapAccessUsage(e: EntitlementRow | null | undefined) {
  if (!e || !e.tier) return null;
  return {
    tier: e.tier,
    daysRemaining: daysRemainingFrom(e.expires_at),
    unlocksUsed: e.unlocks_used ?? 0,
    unlocksRemaining: unlocksRemainingFrom(e.unlocks_used ?? 0, e.unlock_limit ?? 0),
  };
}

export async function employerDashboardAggregate(viewer: Viewer): Promise<EmployerDashboardApiResponse> {
  const dashboard = await employersService.getDashboard(viewer.id) as {
    stats?: { savedCount?: number; unlockedCount?: number; activeEntitlement?: EntitlementRow | null };
  };
  const stats = dashboard.stats;
  return {
    savedCandidatesCount: stats?.savedCount ?? 0,
    unlockedContactsCount: stats?.unlockedCount ?? 0,
    jobListingsCount: 0,
    activeEntitlement: mapEntitlementSummary(stats?.activeEntitlement),
    recentPayments: [],
  };
}

export async function employerAnalyticsAggregate(viewer: Viewer): Promise<EmployerAnalyticsApiResponse> {
  const analytics = await employersService.getAnalytics(viewer.id) as {
    savedCount?: number;
    unlockedCount?: number;
    searchCount?: number;
    distinctViewed?: number;
    activeEntitlement?: EntitlementRow | null;
  };
  return {
    overview: {
      viewedProfiles: analytics.searchCount ?? 0,
      shortlistedCandidates: analytics.savedCount ?? 0,
      contactUnlocks: analytics.unlockedCount ?? 0,
      distinctViewedCandidates: analytics.distinctViewed ?? 0,
    },
    accessUsage: mapAccessUsage(analytics.activeEntitlement),
    recentPayments: [],
  };
}

export async function employerTrendsAggregate(viewer: Viewer, period: string): Promise<EmployerTrendsApiResponse> {
  const validPeriods: TrendPeriod[] = ["30d", "90d", "all"];
  const resolved = (period ?? "30d") as TrendPeriod;
  if (!validPeriods.includes(resolved)) {
    throw ErrValidation;
  }
  const trends = await employersService.getTrends(viewer.id, resolved);
  const toPoints = (rows: { day: Date; count: bigint }[]) =>
    rows.map((r) => ({ date: r.day.toISOString(), count: Number(r.count) }));
  return {
    period: resolved,
    searches: toPoints(trends.search),
    saves: toPoints(trends.saves),
    unlocks: toPoints(trends.unlocks),
  };
}
