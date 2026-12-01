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
          const { serverApiClient } = await import("./api-client");
          const client = await serverApiClient();
          const { data } = await client.get<MeApiResponse>("/v1/me");
          isAdmin = Array.isArray(data.roles) && data.roles.includes("admin");
          adminSource = "api_roles";
        } catch {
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
export async function candidateDashboardAggregate(_viewer: Viewer): Promise<CandidateDashboardApiResponse> {
  const { serverApiClient } = await import("./api-client");
  const client = await serverApiClient();
  const { data } = await client.get<CandidateDashboardApiResponse>("/v1/candidates/dashboard");
  return data;
}

export async function employerDashboardAggregate(_viewer: Viewer): Promise<EmployerDashboardApiResponse> {
  const { serverApiClient } = await import("./api-client");
  const client = await serverApiClient();
  const { data } = await client.get<EmployerDashboardApiResponse>("/v1/employers/dashboard");
  return data;
}

export async function employerAnalyticsAggregate(_viewer: Viewer): Promise<EmployerAnalyticsApiResponse> {
  const { serverApiClient } = await import("./api-client");
  const client = await serverApiClient();
  const { data } = await client.get<EmployerAnalyticsApiResponse>("/v1/employers/analytics");
  return data;
}

export async function employerTrendsAggregate(_viewer: Viewer, period: string): Promise<EmployerTrendsApiResponse> {
  const { serverApiClient } = await import("./api-client");
  const client = await serverApiClient();
  const { data } = await client.get<EmployerTrendsApiResponse>(`/v1/employers/analytics/trends`, {
    params: { period },
  });
  return data;
}
