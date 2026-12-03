import { employerProfilesRepository, type TrendRow } from "../repositories/employer-profiles.repository";
import { entitlementsRepository } from "../repositories/entitlements.repository";
import { eventsRepository } from "../repositories/events.repository";
import { messagesRepository } from "../repositories/messages.repository";
import { ErrNotFound } from "../errors";

export type TrendPeriod = "30d" | "90d" | "all";

function periodToSince(period: TrendPeriod): Date | null {
  if (period === "all") return null;
  const days = period === "30d" ? 30 : 90;
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
}

export const employersService = {
  async getDashboard(userId: string): Promise<Record<string, unknown>> {
    const profile = await employerProfilesRepository.findByUserId(userId);
    if (!profile) {
      return {
        profile: null,
        stats: {
          savedCount: 0,
          unlockedCount: 0,
          unreadMessages: 0,
          activeEntitlement: null,
          recentPayments: [],
        },
      };
    }

    const [savedCount, unlockedCount, activeEntitlement, recentPayments, unreadMessages] = await Promise.all([
      employerProfilesRepository.countSaved(profile.id),
      employerProfilesRepository.countUnlockedContacts(profile.id),
      employerProfilesRepository.getActiveEntitlementWithTier(profile.id),
      employerProfilesRepository.getRecentPayments(profile.id),
      messagesRepository.countUnreadForEmployer(profile.id),
    ]);

    return {
      profile,
      stats: {
        savedCount,
        unlockedCount,
        unreadMessages,
        activeEntitlement,
        recentPayments,
      },
    };
  },

  async getAnalytics(userId: string): Promise<Record<string, unknown>> {
    const profile = await employerProfilesRepository.findByUserId(userId);
    if (!profile) {
      return {
        savedCount: 0,
        unlockedCount: 0,
        searchCount: 0,
        distinctViewed: 0,
        activeEntitlement: null,
      };
    }

    const [savedCount, unlockedCount, searchCount, distinctViewed, activeEntitlement] = await Promise.all([
      employerProfilesRepository.countSaved(profile.id),
      employerProfilesRepository.countUnlockedContacts(profile.id),
      eventsRepository.countEmployerSearches(profile.id),
      eventsRepository.countDistinctViewedForEmployer(profile.id),
      employerProfilesRepository.getActiveEntitlementWithTier(profile.id),
    ]);

    return {
      savedCount,
      unlockedCount,
      searchCount,
      distinctViewed,
      activeEntitlement,
    };
  },

  async getTrends(userId: string, period: TrendPeriod): Promise<{ search: TrendRow[]; saves: TrendRow[]; unlocks: TrendRow[] }> {
    const profile = await employerProfilesRepository.findByUserId(userId);
    if (!profile) {
      return { search: [], saves: [], unlocks: [] };
    }

    const since = periodToSince(period);

    const [search, saves, unlocks] = await Promise.all([
      employerProfilesRepository.getSearchTrends(profile.id, since),
      employerProfilesRepository.getSaveTrends(profile.id, since),
      employerProfilesRepository.getUnlockTrends(profile.id, since),
    ]);

    return { search, saves, unlocks };
  },
};