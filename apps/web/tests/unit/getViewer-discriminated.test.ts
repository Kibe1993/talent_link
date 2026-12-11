import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Viewer } from "@/lib/marketplace/types";

const { mockAuth, mockCurrentUser, mockBuildPrincipal, mockSyncClerk } = vi.hoisted(() => ({
  mockAuth: vi.fn(),
  mockCurrentUser: vi.fn(),
  mockBuildPrincipal: vi.fn(),
  mockSyncClerk: vi.fn(),
}));

vi.mock("@clerk/nextjs/server", () => ({
  auth: mockAuth,
  currentUser: mockCurrentUser,
}));

vi.mock("@/lib/server/auth/principal", () => ({
  buildPrincipal: mockBuildPrincipal,
}));

vi.mock("@/lib/marketplace/store", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/marketplace/store")>();
  return { ...actual, marketplace: { ...actual.marketplace, syncClerk: mockSyncClerk } };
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

const origClerkPub = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
const origClerkSecret = process.env.CLERK_SECRET_KEY;

beforeEach(() => {
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY = "pk_test_123";
  process.env.CLERK_SECRET_KEY = "sk_test_123";
  mockAuth.mockResolvedValue({ userId: "user_1" });
  mockCurrentUser.mockResolvedValue({
    primaryEmailAddress: { emailAddress: "admin@example.com" },
    emailAddresses: [{ emailAddress: "admin@example.com" }],
    fullName: "Admin",
    firstName: "Admin",
    publicMetadata: {},
  });
  mockSyncClerk.mockResolvedValue(baseViewer);
  mockBuildPrincipal.mockResolvedValue({ userId: "user_1", clerkUserId: "user_1", email: "", roles: [] });
});

afterEach(() => {
  if (origClerkPub === undefined) delete process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
  else process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY = origClerkPub;
  if (origClerkSecret === undefined) delete process.env.CLERK_SECRET_KEY;
  else process.env.CLERK_SECRET_KEY = origClerkSecret;
  vi.resetModules();
});

describe("getViewer discriminated union", () => {
  it("returns {kind:'viewer'} when Clerk session is valid", async () => {
    const { getViewer } = await import("@/lib/marketplace/queries");
    const result = await getViewer();
    expect(result.kind).toBe("viewer");
    if (result.kind === "viewer") {
      expect(result.viewer.id).toBe("user_1");
    }
  });

  it("returns {kind:'unauthenticated'} when auth() returns no userId", async () => {
    mockAuth.mockReset();
    mockAuth.mockResolvedValue({ userId: null });
    const { getViewer } = await import("@/lib/marketplace/queries");
    const result = await getViewer();
    expect(result.kind).toBe("unauthenticated");
  });

  it("returns {kind:'infrastructure_error'} with stage='auth' when auth() throws", async () => {
    mockAuth.mockReset();
    mockAuth.mockRejectedValueOnce(new Error("auth failed"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { getViewer } = await import("@/lib/marketplace/queries");
    const result = await getViewer();
    expect(result.kind).toBe("infrastructure_error");
    if (result.kind === "infrastructure_error") {
      expect(result.stage).toBe("auth");
    }
  });

  it("returns {kind:'infrastructure_error'} with stage='syncClerk' when syncClerk throws", async () => {
    mockSyncClerk.mockReset();
    mockSyncClerk.mockRejectedValueOnce(new Error("sync failed"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { getViewer } = await import("@/lib/marketplace/queries");
    const result = await getViewer();
    expect(result.kind).toBe("infrastructure_error");
    if (result.kind === "infrastructure_error") {
      expect(result.stage).toBe("syncClerk");
    }
  });
});

describe("unwrapViewer", () => {
  it("returns Viewer for {kind:'viewer'}", async () => {
    const { unwrapViewer } = await import("@/lib/marketplace/queries");
    const viewer = unwrapViewer({ kind: "viewer", viewer: baseViewer });
    expect(viewer).toBe(baseViewer);
  });

  it("returns null for {kind:'unauthenticated'}", async () => {
    const { unwrapViewer } = await import("@/lib/marketplace/queries");
    const viewer = unwrapViewer({ kind: "unauthenticated" });
    expect(viewer).toBeNull();
  });

  it("returns null for {kind:'infrastructure_error'} instead of crashing", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { unwrapViewer } = await import("@/lib/marketplace/queries");
    const err = new Error("DB down");
    const viewer = unwrapViewer({ kind: "infrastructure_error", error: err, stage: "syncClerk" });
    expect(viewer).toBeNull();
  });
});

describe("getOptionalViewer", () => {
  it("returns Viewer when session is valid", async () => {
    const { getOptionalViewer } = await import("@/lib/marketplace/queries");
    const viewer = await getOptionalViewer();
    expect(viewer).not.toBeNull();
    expect(viewer?.id).toBe("user_1");
  });

  it("returns null when unauthenticated", async () => {
    mockAuth.mockReset();
    mockAuth.mockResolvedValue({ userId: null });
    const { getOptionalViewer } = await import("@/lib/marketplace/queries");
    const viewer = await getOptionalViewer();
    expect(viewer).toBeNull();
  });

  it("returns null on infrastructure error (graceful degradation)", async () => {
    mockAuth.mockReset();
    mockAuth.mockRejectedValueOnce(new Error("network down"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { getOptionalViewer } = await import("@/lib/marketplace/queries");
    const viewer = await getOptionalViewer();
    expect(viewer).toBeNull();
  });
});