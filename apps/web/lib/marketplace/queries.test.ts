import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { candidateDashboardAggregate, employerDashboardAggregate, employerTrendsAggregate } from "./queries";
import type { Viewer } from "./types";

function mkViewer(partial: Partial<Viewer> & Pick<Viewer, "role" | "subscribed">): Viewer {
  return {
    id: partial.id ?? "viewer-1",
    email: "person@example.co.ke",
    name: "Person",
    role: partial.role,
    memberships: partial.role ? [partial.role] : [],
    accountReview: false,
    subscribed: partial.subscribed,
    plan: partial.plan ?? null,
    subscriptionExpiresAt: null,
    isAdmin: partial.isAdmin ?? false,
  };
}

const origSource = process.env.MARKETPLACE_SOURCE;
const origApiUrl = process.env.MARKETPLACE_API_BASE_URL;

afterEach(() => {
  if (origSource === undefined) delete process.env.MARKETPLACE_SOURCE;
  else process.env.MARKETPLACE_SOURCE = origSource;
  if (origApiUrl === undefined) delete process.env.MARKETPLACE_API_BASE_URL;
  else process.env.MARKETPLACE_API_BASE_URL = origApiUrl;
  vi.resetModules();
});

describe("candidateDashboardAggregate (json source)", () => {
  beforeEach(() => {
    process.env.MARKETPLACE_SOURCE = "json";
  });

  it("returns zero profile views from json store", async () => {
    const viewer = mkViewer({ role: "candidate", subscribed: false });
    const result = await candidateDashboardAggregate(viewer);
    expect(result.profileViews).toBe(0);
    expect(result.unreadMessages).toBe(0);
    expect(result.shortlistedBy).toBeGreaterThanOrEqual(0);
    expect(result.applications).toBeGreaterThanOrEqual(0);
  });

  it("includes profile completion percentage", async () => {
    const viewer = mkViewer({ role: "candidate", subscribed: false });
    const result = await candidateDashboardAggregate(viewer);
    expect(result.profileCompletion).toBeGreaterThanOrEqual(0);
    expect(result.profileCompletion).toBeLessThanOrEqual(100);
  });
});

describe("employerDashboardAggregate (json source)", () => {
  beforeEach(() => {
    process.env.MARKETPLACE_SOURCE = "json";
  });

  it("returns zero unlocked contacts from json store", async () => {
    const viewer = mkViewer({ role: "employer", subscribed: false });
    const result = await employerDashboardAggregate(viewer);
    expect(result.unlockedContactsCount).toBe(0);
    expect(result.savedCandidatesCount).toBeGreaterThanOrEqual(0);
    expect(result.jobListingsCount).toBeGreaterThanOrEqual(0);
  });

  it("returns null activeEntitlement when not subscribed", async () => {
    const viewer = mkViewer({ role: "employer", subscribed: false });
    const result = await employerDashboardAggregate(viewer);
    expect(result.activeEntitlement).toBeNull();
  });

  it("returns entitlement when subscribed", async () => {
    const viewer = mkViewer({ role: "employer", subscribed: true, plan: "bronze" });
    const result = await employerDashboardAggregate(viewer);
    expect(result.activeEntitlement).not.toBeNull();
    expect(result.activeEntitlement?.tier).toBe("bronze");
  });
});

describe("employerTrendsAggregate (json source)", () => {
  beforeEach(() => {
    process.env.MARKETPLACE_SOURCE = "json";
  });

  it("returns empty trend arrays", async () => {
    const viewer = mkViewer({ role: "employer", subscribed: false });
    const result = await employerTrendsAggregate(viewer, "30d");
    expect(result.period).toBe("30d");
    expect(result.searches).toEqual([]);
    expect(result.saves).toEqual([]);
    expect(result.unlocks).toEqual([]);
  });
});

describe("employerTrendsAggregate (api source, unreachable)", () => {
  beforeEach(() => {
    process.env.MARKETPLACE_SOURCE = "api";
    process.env.MARKETPLACE_API_BASE_URL = "http://localhost:1";
  });

  it("falls back to empty arrays when API unreachable", async () => {
    const viewer = mkViewer({ role: "employer", subscribed: false });
    const result = await employerTrendsAggregate(viewer, "30d");
    expect(result.searches).toEqual([]);
    expect(result.saves).toEqual([]);
    expect(result.unlocks).toEqual([]);
  });
});