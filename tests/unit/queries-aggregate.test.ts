import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { mockEmployersService, mockCandidatesService, mockPaymentsRepository, mockVerificationsRepository } = vi.hoisted(() => ({
  mockEmployersService: {
    getDashboard: vi.fn(),
    getAnalytics: vi.fn(),
    getTrends: vi.fn(),
  },
  mockCandidatesService: {
    getDashboard: vi.fn(),
  },
  mockPaymentsRepository: {
    findByEmployer: vi.fn(),
  },
  mockVerificationsRepository: {
    findLatestForEmployer: vi.fn(),
  },
}));

vi.mock("@/lib/server/services/employers.service", () => ({
  employersService: mockEmployersService,
  get __esModule() {
    return true;
  },
}));

vi.mock("@/lib/server/services/candidates.service", () => ({
  candidatesService: mockCandidatesService,
}));

vi.mock("@/lib/server/repositories/payments.repository", () => ({
  paymentsRepository: mockPaymentsRepository,
}));

vi.mock("@/lib/server/repositories/verifications.repository", () => ({
  verificationsRepository: mockVerificationsRepository,
}));

vi.mock("@/lib/server/db", () => ({
  getPool: vi.fn(),
  classifyDbError: () => "sql_error",
  operatorHintFor: () => "hint",
  __resetPool: () => {},
}));

import {
  candidateDashboardAggregate,
  employerDashboardAggregate,
  employerAnalyticsAggregate,
  employerTrendsAggregate,
} from "@/lib/marketplace/queries";
import { ErrValidation } from "@/lib/server/errors";
import type { Viewer } from "@/lib/marketplace/types";

const viewer: Viewer = {
  id: "user_1",
  email: "employer@example.com",
  name: "Employer",
  role: "employer",
  memberships: ["employer"],
  accountReview: false,
  subscribed: true,
  plan: "gold",
  subscriptionExpiresAt: null,
  isAdmin: false,
};

beforeEach(() => {
  mockEmployersService.getDashboard.mockReset();
  mockEmployersService.getAnalytics.mockReset();
  mockEmployersService.getTrends.mockReset();
  mockCandidatesService.getDashboard.mockReset();
  mockPaymentsRepository.findByEmployer.mockReset();
  mockPaymentsRepository.findByEmployer.mockResolvedValue([]);
  mockVerificationsRepository.findLatestForEmployer.mockReset();
  mockVerificationsRepository.findLatestForEmployer.mockResolvedValue(null);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Bug 2: aggregate functions call services directly (no self-fetch)", () => {
  it("candidateDashboardAggregate calls candidatesService.getDashboard with viewer.id", async () => {
    const lastUpdated = new Date("2026-12-01T00:00:00Z");
    mockCandidatesService.getDashboard.mockResolvedValue({
      profile: {
        profile_completion: 80,
        profile_status: "published",
        verification_status: "verified",
        last_updated_at: lastUpdated,
      },
      stats: { profileViews: 5, shortlisted: 2, unreadMessages: 1 },
    });
    const result = await candidateDashboardAggregate(viewer);
    expect(mockCandidatesService.getDashboard).toHaveBeenCalledWith("user_1");
    expect(mockCandidatesService.getDashboard).toHaveBeenCalledTimes(1);
    expect(result).toEqual({
      profileViews: 5,
      shortlistedBy: 2,
      applications: 0,
      unreadMessages: 1,
      profileCompletion: 80,
      status: "published",
      isVerified: true,
      plan: null,
      lastUpdatedAt: lastUpdated.toISOString(),
    });
  });

  it("employerDashboardAggregate calls employersService.getDashboard with viewer.id", async () => {
    mockEmployersService.getDashboard.mockResolvedValue({
      profile: { id: "ep_1" },
      stats: { savedCount: 3, unlockedCount: 1, unreadMessages: 0, activeEntitlement: null, recentPayments: [] },
    });
    const paymentDate = new Date("2026-12-01T00:00:00Z");
    mockPaymentsRepository.findByEmployer.mockResolvedValue([
      { id: "pay_1", amount_cents: 5000, package_name: "Monthly", created_at: paymentDate },
    ]);
    const result = await employerDashboardAggregate(viewer, "user_1", "ep_1");
    expect(mockEmployersService.getDashboard).toHaveBeenCalledWith("user_1");
    expect(result).toEqual({
      savedCandidatesCount: 3,
      unlockedContactsCount: 1,
      jobListingsCount: 0,
      activeEntitlement: null,
      recentPayments: [{ id: "pay_1", amount: 50, packageName: "Monthly", createdAt: paymentDate.toISOString() }],
      verificationStatus: null,
    });
  });

  it("employerAnalyticsAggregate calls employersService.getAnalytics with viewer.id", async () => {
    mockEmployersService.getAnalytics.mockResolvedValue({
      savedCount: 5,
      unlockedCount: 2,
      searchCount: 10,
      distinctViewed: 8,
      activeEntitlement: null,
    });
    const paymentDate = new Date("2026-12-01T00:00:00Z");
    mockPaymentsRepository.findByEmployer.mockResolvedValue([
      { id: "pay_1", amount_cents: 5000, package_name: "Monthly", created_at: paymentDate },
    ]);
    const result = await employerAnalyticsAggregate(viewer);
    expect(mockEmployersService.getAnalytics).toHaveBeenCalledWith("user_1");
    expect(result).toEqual({
      overview: {
        viewedProfiles: 10,
        shortlistedCandidates: 5,
        contactUnlocks: 2,
        distinctViewedCandidates: 8,
      },
      accessUsage: null,
      recentPayments: [{ id: "pay_1", amount: 50, packageName: "Monthly", createdAt: paymentDate.toISOString() }],
    });
  });

  it("employerTrendsAggregate maps TrendRow to TrendPoint and renames search→searches", async () => {
    const day1 = new Date("2026-12-01T00:00:00Z");
    const day2 = new Date("2026-12-02T00:00:00Z");
    mockEmployersService.getTrends.mockResolvedValue({
      search: [{ day: day1, count: BigInt(5) }, { day: day2, count: BigInt(3) }],
      saves: [{ day: day1, count: BigInt(2) }],
      unlocks: [],
    });
    const result = await employerTrendsAggregate(viewer, "30d");
    expect(mockEmployersService.getTrends).toHaveBeenCalledWith("user_1", "30d");
    expect(result.period).toBe("30d");
    expect(result.searches).toEqual([
      { date: day1.toISOString(), count: 5 },
      { date: day2.toISOString(), count: 3 },
    ]);
    expect(result.saves).toEqual([{ date: day1.toISOString(), count: 2 }]);
    expect(result.unlocks).toEqual([]);
  });

  it("employerTrendsAggregate defaults period to 30d when undefined", async () => {
    mockEmployersService.getTrends.mockResolvedValue({ search: [], saves: [], unlocks: [] });
    const result = await employerTrendsAggregate(viewer, undefined as unknown as string);
    expect(mockEmployersService.getTrends).toHaveBeenCalledWith("user_1", "30d");
    expect(result.period).toBe("30d");
  });

  it("employerTrendsAggregate rejects empty string period", async () => {
    mockEmployersService.getTrends.mockResolvedValue({ search: [], saves: [], unlocks: [] });
    await expect(employerTrendsAggregate(viewer, "")).rejects.toBe(ErrValidation);
  });

  it("employerTrendsAggregate throws ErrValidation for invalid period", async () => {
    mockEmployersService.getTrends.mockResolvedValue({ search: [], saves: [], unlocks: [] });
    await expect(employerTrendsAggregate(viewer, "7d")).rejects.toBe(ErrValidation);
    expect(mockEmployersService.getTrends).not.toHaveBeenCalled();
  });

  it("employerTrendsAggregate accepts 90d and all", async () => {
    mockEmployersService.getTrends.mockResolvedValue({ search: [], saves: [], unlocks: [] });
    await employerTrendsAggregate(viewer, "90d");
    expect(mockEmployersService.getTrends).toHaveBeenCalledWith("user_1", "90d");
    await employerTrendsAggregate(viewer, "all");
    expect(mockEmployersService.getTrends).toHaveBeenCalledWith("user_1", "all");
  });

  it("propagates service errors", async () => {
    const serviceErr = new Error("profile not found");
    mockEmployersService.getDashboard.mockRejectedValue(serviceErr);
    await expect(employerDashboardAggregate(viewer, "user_1", "ep_1")).rejects.toBe(serviceErr);
  });
});