import type { Principal } from "../auth/principal";
import { candidateProfilesRepository, type CandidateProfileRow } from "../repositories/candidate-profiles.repository";
import { employerProfilesRepository } from "../repositories/employer-profiles.repository";
import { entitlementsRepository } from "../repositories/entitlements.repository";
import { eventsRepository } from "../repositories/events.repository";
import { messagesRepository } from "../repositories/messages.repository";
import { ErrNotFound } from "../errors";
import { log } from "../logger";
import { parseCandidateDetails } from "../../marketplace/onboarding";
import type { CandidateDetails } from "../../marketplace/types";

const STALE_PROFILE_DAYS = 90;
const TIER_BRONZE = "Bronze";

function isStale(lastUpdatedAt: Date): boolean {
  const cutoff = Date.now() - STALE_PROFILE_DAYS * 24 * 60 * 60 * 1000;
  return lastUpdatedAt.getTime() < cutoff;
}

function applyTierGating(profile: CandidateProfileRow, viewer: Principal | null, hasUnlocked: boolean, tier: string | null): Record<string, unknown> {
  const isOwner = viewer?.userId === profile.user_id;
  const isAdmin = viewer?.roles.includes("admin") === true;
  const isEmployer = viewer?.roles.includes("employer") === true;

  if (isOwner || isAdmin) {
    return { ...profile, search_tsv: undefined };
  }

  const fullAccess = isEmployer && tier !== null && tier !== TIER_BRONZE;
  const includeContact = isEmployer && hasUnlocked;

  return {
    id: profile.id,
    user_id: profile.user_id,
    name: profile.name,
    headline: profile.headline,
    field: profile.field,
    qualification: fullAccess ? profile.qualification : "",
    years: fullAccess ? profile.years : 0,
    availability: profile.availability,
    rate_label: fullAccess ? profile.rate_label : "",
    bio: fullAccess ? profile.bio : "",
    skills: fullAccess ? profile.skills : [],
    phone: includeContact ? profile.phone : "",
    email: includeContact ? profile.email : "",
    profile_status: profile.profile_status,
    visibility: profile.visibility,
    verification_status: profile.verification_status,
    premium_category: profile.premium_category,
    profile_completion: profile.profile_completion,
    county_id: profile.county_id,
    industry_id: profile.industry_id,
    occupation_id: profile.occupation_id,
    last_updated_at: profile.last_updated_at,
    created_at: profile.created_at,
  };
}

export const candidatesService = {
  async getById(id: string, viewer: Principal | null): Promise<Record<string, unknown>> {
    const profile = await candidateProfilesRepository.findById(id);
    if (!profile) {
      throw ErrNotFound;
    }

    let hasUnlocked = false;
    let tier: string | null = null;

    if (viewer?.roles.includes("employer")) {
      const employerProfile = await employerProfilesRepository.findByUserId(viewer.userId);
      if (employerProfile) {
        const [unlocked, entitlement] = await Promise.all([
          entitlementsRepository.checkAlreadyUnlocked(employerProfile.id, id),
          employerProfilesRepository.getActiveEntitlementWithTier(employerProfile.id),
        ]);
        hasUnlocked = unlocked;
        tier = entitlement?.tier ?? null;
      }
    }

    return applyTierGating(profile, viewer, hasUnlocked, tier);
  },

  async getDashboard(userId: string): Promise<Record<string, unknown>> {
    const profile = await candidateProfilesRepository.findByUserId(userId);
    if (!profile) {
      throw ErrNotFound;
    }

    const profileStatus = isStale(profile.last_updated_at) ? "hidden-inactivity" : profile.profile_status;

    const [profileViews, shortlisted, unreadMessages] = await Promise.all([
      eventsRepository.countProfileViewsForCandidate(profile.id),
      candidateProfilesRepository.countShortlisted(profile.id),
      messagesRepository.countUnreadForCandidate(profile.id),
    ]);

    return {
      profile: {
        ...profile,
        profile_status: profileStatus,
        search_tsv: undefined,
      },
      stats: {
        profileViews,
        shortlisted,
        unreadMessages,
      },
    };
  },

  async ensureDraftProfile(userId: string, seed: {
    name: string;
    email: string;
    headline?: string;
    phone?: string;
    bio?: string;
  }): Promise<CandidateProfileRow> {
    const existing = await candidateProfilesRepository.findByUserId(userId);
    if (existing) {
      return existing;
    }
    return candidateProfilesRepository.upsert(null, {
      userId,
      countyId: null,
      industryId: null,
      occupationId: null,
      name: seed.name || "Candidate",
      headline: seed.headline ?? "",
      field: "",
      qualification: "",
      years: 0,
      availability: "full-time",
      rateLabel: "",
      bio: seed.bio ?? "",
      skills: [],
      phone: seed.phone ?? "",
      email: seed.email,
      profileStatus: "draft",
      visibility: "hidden",
      details: null,
    });
  },

  async loadMergedDraft(userId: string): Promise<CandidateDetails | null> {
    try {
      const drafts = await candidateProfilesRepository.getDrafts(userId);
      if (drafts.length === 0) {
        return null;
      }
      let merged: Record<string, unknown> = {};
      for (const draft of drafts) {
        merged = { ...merged, ...draft.data };
      }
      const parsed = parseCandidateDetails(merged);
      if (!parsed.ok) {
        log.warn("onboarding.draft.load_parse_failed", { userId, error: parsed.error });
        return null;
      }
      return parsed.details;
    } catch (err) {
      log.warn("onboarding.draft.load_failed", {
        userId,
        err: err instanceof Error ? err.message : String(err),
      });
      return null;
    }
  },
};