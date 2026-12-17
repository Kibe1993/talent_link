import { cache } from "react";

import { clerkConfigured } from "@/lib/config";
import { presentProfile, toCard } from "./access";
import { marketplace } from "./store";
import { readSessionUserId } from "./session";
import { computeCompletion } from "./completion";
import { resolveAdminFromMetadata } from "./admin-role";
import { resolveAdminStatus } from "@/lib/server/auth/admin-status";
import type { AdminRoleSource } from "./admin-role";
import type { TalentQuery, Viewer, TalentCardData, CategoryId, Availability } from "./types";
import type {
  CandidateDashboardApiResponse,
  EmployerDashboardApiResponse,
  EmployerAnalyticsApiResponse,
  EmployerTrendsApiResponse,
  MeApiResponse,
  RecentPayment,
} from "./api-client";
import { employersService, type TrendPeriod } from "@/lib/server/services/employers.service";
import { candidatesService } from "@/lib/server/services/candidates.service";
import { paymentsRepository } from "@/lib/server/repositories/payments.repository";
import { verificationsRepository } from "@/lib/server/repositories/verifications.repository";
import { candidateProfilesRepository, type SearchFilters, type CandidateProfileRow } from "@/lib/server/repositories/candidate-profiles.repository";
import { employerProfilesRepository } from "@/lib/server/repositories/employer-profiles.repository";
import { usersRepository } from "@/lib/server/repositories/users.repository";
import { userRolesRepository } from "@/lib/server/repositories/user-roles.repository";

import { countiesRepository } from "@/lib/server/repositories/counties.repository";
import { ErrValidation } from "@/lib/server/errors";
import { log } from "@/lib/server/logger";
import { resolvePhotoUrl } from "@/lib/server/media/asset-resolver";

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

export type ViewerResult =
  | { kind: "unauthenticated" }
  | { kind: "viewer"; viewer: Viewer }
  | { kind: "infrastructure_error"; error: unknown; stage: string };

export const getViewer = cache(async (): Promise<ViewerResult> => {
  if (clerkConfigured) {
    let stage: "auth" | "currentUser" | "syncClerk" = "auth";
    let attempts = 0;
    try {
      const { auth, currentUser } = await import("@clerk/nextjs/server");
      const { userId } = await auth();
      if (!userId) {
        return { kind: "unauthenticated" };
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
      if (!clerkUser) {
        log.warn("viewer.deleted_in_clerk", { clerkUserId: userId, route: await readRouteBestEffort() });
        return { kind: "unauthenticated" };
      }
      const email = clerkUser?.primaryEmailAddress?.emailAddress ?? clerkUser?.emailAddresses[0]?.emailAddress ?? "";
      const name = clerkUser?.fullName || clerkUser?.firstName || email;
      try {
        const existingUser = await usersRepository.findByClerkId(userId);
        if (existingUser?.status === "deleted") {
          log.warn("viewer.deleted_in_supabase", { clerkUserId: userId });
          return { kind: "unauthenticated" };
        }
      } catch (err) {
        log.warn("viewer.deleted_check_failed", {
          clerkUserId: userId,
          err: err instanceof Error ? err.message : String(err),
        });
      }
      stage = "syncClerk";
      const viewer = await marketplace.syncClerk({ clerkId: userId, email, name });
      if (viewer) {
        try {
          const supabaseUser = await usersRepository.findByClerkId(userId);
          if (supabaseUser && supabaseUser.status === "deleted") {
            log.warn("viewer.deleted_in_supabase", { clerkUserId: userId });
            return { kind: "unauthenticated" };
          }
          if (!supabaseUser) {
            log.warn("viewer.identity.pending_sync", { clerkUserId: userId });
          } else {
            const dbRoles = await userRolesRepository.findByUserId(supabaseUser.id);
            const validRoles = dbRoles.filter(
              (r): r is "candidate" | "employer" => r === "candidate" || r === "employer",
            );
            if (validRoles.length > 0) {
              if (viewer.role === null) {
                viewer.role = validRoles[0];
              }
              viewer.memberships = validRoles;
            }
          }
        } catch (err) {
          log.warn("viewer.supabase_sync_failed", {
            clerkUserId: userId,
            err: err instanceof Error ? err.message : String(err),
          });
        }
      }
      if (!viewer) {
        const metadata = (clerkUser as { publicMetadata?: unknown } | null)?.publicMetadata;
        const metadataRole =
          typeof metadata === "object" && metadata !== null
            ? (metadata as { role?: unknown }).role
            : undefined;
        if (metadataRole === "employer" || metadataRole === "candidate") {
          return {
            kind: "viewer",
            viewer: {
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
            },
          };
        }
        return {
          kind: "viewer",
          viewer: {
            id: userId,
            email,
            name,
            role: null,
            memberships: [],
            accountReview: false,
            subscribed: false,
            plan: null,
            subscriptionExpiresAt: null,
            isAdmin: false,
          },
        };
      }
      let isAdmin = false;
      let adminSource: AdminRoleSource = "default_false";
      const metadataStatus = resolveAdminStatus(clerkUser, null);
      if (metadataStatus.kind === "admin") {
        isAdmin = true;
        adminSource = metadataStatus.source;
      } else if (metadataStatus.kind === "not_admin") {
        isAdmin = false;
        adminSource = metadataStatus.source;
      } else {
        try {
          const { buildPrincipal } = await import("@/lib/server/auth/principal");
          const principal = await buildPrincipal();
          const dbStatus = resolveAdminStatus(clerkUser, principal);
          isAdmin = dbStatus.kind === "admin";
          adminSource = dbStatus.kind === "admin" || dbStatus.kind === "not_admin" ? dbStatus.source : "default_false";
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
            log.warn("viewer.admin.db_unavailable", { clerkUserId: userId, failureCategory });
          }
          isAdmin = false;
          adminSource = "default_false";
        }
      }
      log.info("viewer.admin.resolved", { source: adminSource, isAdmin, clerkUserId: userId });
      return { kind: "viewer", viewer: { ...viewer, isAdmin } };
    } catch (err) {
      console.error(
        "viewer.lookup.failed",
        { stage, route: await readRouteBestEffort(), attempts: attempts || 1, ...describeClerkError(err) },
        err,
      );
      return { kind: "infrastructure_error", error: err, stage };
    }
  }

  const userId = await readSessionUserId();
  if (!userId) {
    return { kind: "unauthenticated" };
  }
  const viewer = await marketplace.viewer(userId);
  if (!viewer) {
    return { kind: "unauthenticated" };
  }
  return { kind: "viewer", viewer: { ...viewer, isAdmin: false } };
});

export function unwrapViewer(result: ViewerResult): Viewer | null {
  if (result.kind === "viewer") return result.viewer;
  if (result.kind === "unauthenticated") return null;
  console.error("viewer.infrastructure_error", { stage: result.stage, error: result.error });
  return null;
}

export async function getOptionalViewer(): Promise<Viewer | null> {
  return unwrapViewer(await getViewer());
}

export async function getSupabaseUserId(): Promise<string | null> {
  if (!clerkConfigured) return null;
  const { auth } = await import("@clerk/nextjs/server");
  const { userId: clerkUserId } = await auth();
  if (!clerkUserId) return null;
  const user = await usersRepository.findByClerkId(clerkUserId);
  if (!user || user.status === "deleted") return null;
  return user.id;
}

export const getCandidateAvatarUrl = cache(async (): Promise<string | null> => {
  const supabaseUserId = await getSupabaseUserId();
  if (!supabaseUserId) return null;
  try {
    const profile = await candidateProfilesRepository.findByUserId(supabaseUserId);
    return profile?.photo_cloudinary_url ?? null;
  } catch (err) {
    log.warn("getCandidateAvatarUrl failed", { error: String(err), route: await readRouteBestEffort() });
    return null;
  }
});

export const getEmployerAvatarUrl = cache(async (viewerId: string): Promise<string | null> => {
  const supabaseUserId = await getSupabaseUserId();
  if (!supabaseUserId) return null;
  try {
    const [supabaseProfile, fileProfile] = await Promise.all([
      employerProfilesRepository.findByUserId(supabaseUserId),
      marketplace.employerProfile(viewerId),
    ]);
    return (
      supabaseProfile?.logo_cloudinary_url ??
      (fileProfile?.details?.logoFile ? `/media/logos/${viewerId}` : null)
    );
  } catch (err) {
    log.warn("getEmployerAvatarUrl failed", { error: String(err), route: await readRouteBestEffort() });
    return null;
  }
});

function rowToCard(row: CandidateProfileRow): TalentCardData {
  return {
    id: row.id,
    name: row.name,
    headline: row.headline,
    category: (row.premium_category || "professionals") as CategoryId,
    field: row.field,
    qualification: row.qualification,
    county: "",
    rateLabel: row.rate_label,
    years: row.years,
    availability: (row.availability || "full-time") as Availability,
    skills: row.skills,
    photoUrl: resolvePhotoUrl(row.photo_cloudinary_url ?? null, row.id),
  };
}

export async function searchTalent(query: TalentQuery): Promise<TalentCardData[]> {
  const useFallback = process.env.MARKETPLACE_FILE_STORE_FALLBACK === "true";

  if (!useFallback) {
    try {
      let countyId: string | null = null;
      if (query.county) {
        const county = await countiesRepository.findByName(query.county);
        countyId = county?.id ?? null;
      }
      const filters: SearchFilters = {
        query: query.q ?? null,
        countyId,
        industryId: null,
        occupationId: null,
        field: query.field ?? null,
        qualification: query.qualification ?? null,
        availability: query.availability ?? null,
      };
      const rows = await candidateProfilesRepository.search(filters, 100, 0);
      return rows.map(rowToCard);
    } catch (err) {
      log.warn("search.supabase_failed", {
        err: err instanceof Error ? err.message : String(err),
      });
    }
  }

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
  let dashboard: Record<string, unknown>;
  try {
    dashboard = await candidatesService.getDashboard(viewer.id);
  } catch {
    return {
      profileViews: 0,
      shortlistedBy: 0,
      applications: 0,
      unreadMessages: 0,
      profileCompletion: 0,
      status: "draft",
      isVerified: false,
      plan: null,
      lastUpdatedAt: null,
    };
  }
  const profile = dashboard.profile as {
    profile_completion: number;
    profile_status: string;
    verification_status: string;
    last_updated_at: Date;
  };
  const stats = dashboard.stats as {
    profileViews: number;
    shortlisted: number;
    unreadMessages: number;
  };
  return {
    profileViews: stats.profileViews,
    shortlistedBy: stats.shortlisted,
    applications: 0, // TODO Phase 2: wire applicationsRepository.countByCandidate when table exists
    unreadMessages: stats.unreadMessages,
    profileCompletion: profile.profile_completion,
    status: profile.profile_status,
    isVerified: profile.verification_status === "verified",
    plan: null, // TODO: wire from active entitlement tier
    lastUpdatedAt: profile.last_updated_at.toISOString(),
  };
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

async function mapRecentPayments(employerId: string): Promise<RecentPayment[]> {
  const rows = await paymentsRepository.findByEmployer(employerId);
  return rows.slice(0, 5).map((r) => ({
    id: r.id,
    amount: r.amount_cents / 100,
    packageName: r.package_name,
    createdAt: r.created_at.toISOString(),
  }));
}

export async function employerDashboardAggregate(
  viewer: Viewer,
  supabaseUserId: string | null,
  employerProfileId: string | null,
): Promise<EmployerDashboardApiResponse> {
  const dashboard = await employersService.getDashboard(supabaseUserId ?? viewer.id) as {
    stats?: { savedCount?: number; unlockedCount?: number; activeEntitlement?: EntitlementRow | null };
  };
  const stats = dashboard.stats;
  const latestVerification = employerProfileId
    ? await verificationsRepository.findLatestForEmployer(employerProfileId)
    : null;
  return {
    savedCandidatesCount: stats?.savedCount ?? 0,
    unlockedContactsCount: stats?.unlockedCount ?? 0,
    jobListingsCount: 0, // TODO Phase 2: wire jobsRepository.countByEmployer when repository exists
    activeEntitlement: mapEntitlementSummary(stats?.activeEntitlement),
    recentPayments: employerProfileId ? await mapRecentPayments(employerProfileId) : [],
    verificationStatus: latestVerification?.status as "approved" | "pending" | "rejected" | null ?? null,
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
    recentPayments: await mapRecentPayments(viewer.id),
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
