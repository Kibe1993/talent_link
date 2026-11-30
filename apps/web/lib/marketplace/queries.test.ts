import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { candidateDashboardAggregate, employerDashboardAggregate, employerTrendsAggregate } from "./queries";
import type { Viewer } from "./types";

const { mockAuth, mockCurrentUser, mockServerApiClient, mockSyncClerk } = vi.hoisted(() => ({
  mockAuth: vi.fn(),
  mockCurrentUser: vi.fn(),
  mockServerApiClient: vi.fn(),
  mockSyncClerk: vi.fn(),
}));

vi.mock("@clerk/nextjs/server", () => ({
  auth: mockAuth,
  currentUser: mockCurrentUser,
}));

vi.mock("./api-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./api-client")>();
  return { ...actual, serverApiClient: mockServerApiClient };
});

vi.mock("./store", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./store")>();
  return { ...actual, marketplace: { ...actual.marketplace, syncClerk: mockSyncClerk } };
});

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
const origClerkPub = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
const origClerkSecret = process.env.CLERK_SECRET_KEY;

afterEach(() => {
  if (origSource === undefined) delete process.env.MARKETPLACE_SOURCE;
  else process.env.MARKETPLACE_SOURCE = origSource;
  if (origApiUrl === undefined) delete process.env.MARKETPLACE_API_BASE_URL;
  else process.env.MARKETPLACE_API_BASE_URL = origApiUrl;
  if (origClerkPub === undefined) delete process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
  else process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY = origClerkPub;
  if (origClerkSecret === undefined) delete process.env.CLERK_SECRET_KEY;
  else process.env.CLERK_SECRET_KEY = origClerkSecret;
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
const baseViewer: Viewer = {
  id: "user_1",
  email: "admin@example.com",
  name: "Admin",
  role: "candidate",
  memberships: [],
  accountReview: false,
  subscribed: false,
  plan: null,
  subscriptionExpiresAt: null,
  isAdmin: false,
};

function setupClerkMocks() {
  mockAuth.mockResolvedValue({ userId: "user_1" });
  mockCurrentUser.mockResolvedValue({
    primaryEmailAddress: { emailAddress: "admin@example.com" },
    emailAddresses: [{ emailAddress: "admin@example.com" }],
    fullName: "Admin",
    firstName: "Admin",
  });
  mockSyncClerk.mockResolvedValue(baseViewer);
}

describe("getViewer (api source)", () => {
  beforeEach(() => {
    process.env.MARKETPLACE_SOURCE = "api";
    process.env.MARKETPLACE_API_BASE_URL = "http://localhost:8080";
    process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY = "pk_test_123";
    process.env.CLERK_SECRET_KEY = "sk_test_123";
    setupClerkMocks();
  });

  it("derives isAdmin=true when /v1/me roles include admin", async () => {
    mockServerApiClient.mockResolvedValue({
      get: vi.fn().mockResolvedValue({
        data: { id: "user_1", clerkUserId: "user_1", email: "admin@example.com", status: "active", roles: ["admin"] },
      }),
    });

    const { getViewer } = await import("./queries");
    const viewer = await getViewer();
    expect(viewer).not.toBeNull();
    expect(viewer?.isAdmin).toBe(true);
  });

  it("derives isAdmin=false when /v1/me roles do not include admin", async () => {
    mockServerApiClient.mockResolvedValue({
      get: vi.fn().mockResolvedValue({
        data: { id: "user_1", clerkUserId: "user_1", email: "person@example.com", status: "active", roles: ["candidate"] },
      }),
    });

    const { getViewer } = await import("./queries");
    const viewer = await getViewer();
    expect(viewer).not.toBeNull();
    expect(viewer?.isAdmin).toBe(false);
  });

  it("fails closed to isAdmin=false when /v1/me rejects", async () => {
    mockServerApiClient.mockResolvedValue({
      get: vi.fn().mockRejectedValue(new Error("network error")),
    });

    const { getViewer } = await import("./queries");
    const viewer = await getViewer();
    expect(viewer).not.toBeNull();
    expect(viewer?.isAdmin).toBe(false);
  });
});

describe("getViewer (json source)", () => {
  beforeEach(() => {
    process.env.MARKETPLACE_SOURCE = "json";
    process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY = "pk_test_123";
    process.env.CLERK_SECRET_KEY = "sk_test_123";
    setupClerkMocks();
  });

  it("still calls /v1/me for admin role check and derives isAdmin", async () => {
    mockServerApiClient.mockResolvedValue({
      get: vi.fn().mockResolvedValue({
        data: { id: "user_1", clerkUserId: "user_1", email: "person@example.com", status: "active", roles: ["candidate"] },
      }),
    });

    const { getViewer } = await import("./queries");
    const viewer = await getViewer();
    expect(viewer).not.toBeNull();
    expect(viewer?.isAdmin).toBe(false);
  });

  it("derives isAdmin=true from /v1/me even in json mode", async () => {
    mockServerApiClient.mockResolvedValue({
      get: vi.fn().mockResolvedValue({
        data: { id: "user_1", clerkUserId: "user_1", email: "admin@example.com", status: "active", roles: ["admin"] },
      }),
    });

    const { getViewer } = await import("./queries");
    const viewer = await getViewer();
    expect(viewer).not.toBeNull();
    expect(viewer?.isAdmin).toBe(true);
  });
});