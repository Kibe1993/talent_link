import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";


import type { Viewer } from "./types";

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
void mkViewer;

const origClerkPub = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
const origClerkSecret = process.env.CLERK_SECRET_KEY;

afterEach(() => {
  if (origClerkPub === undefined) delete process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
  else process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY = origClerkPub;
  if (origClerkSecret === undefined) delete process.env.CLERK_SECRET_KEY;
  else process.env.CLERK_SECRET_KEY = origClerkSecret;
  vi.resetModules();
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

function findLogCall(calls: unknown[][], eventName: string): Record<string, unknown> | undefined {
  for (const call of calls) {
    if (typeof call[0] === "string") {
      try {
        const parsed = JSON.parse(call[0]) as Record<string, unknown>;
        if (parsed.event === eventName) return parsed;
      } catch {
        // not a JSON log line, skip
      }
    }
  }
  return undefined;
}

function setupClerkMocks(publicMetadata: Record<string, unknown> = {}) {
  mockAuth.mockResolvedValue({ userId: "user_1" });
  mockCurrentUser.mockResolvedValue({
    primaryEmailAddress: { emailAddress: "admin@example.com" },
    emailAddresses: [{ emailAddress: "admin@example.com" }],
    fullName: "Admin",
    firstName: "Admin",
    publicMetadata,
  });
  mockSyncClerk.mockResolvedValue(baseViewer);
}

describe("getOptionalViewer (api source)", () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY = "pk_test_123";
    process.env.CLERK_SECRET_KEY = "sk_test_123";
    setupClerkMocks();
  });

  it("derives isAdmin=true when /v1/me roles include admin", async () => {
    mockBuildPrincipal.mockResolvedValue({ userId: "user_1", clerkUserId: "user_1", email: "admin@example.com", roles: ["admin"] });

    const { getOptionalViewer } = await import("./queries");
    const viewer = await getOptionalViewer();
    expect(viewer).not.toBeNull();
    expect(viewer?.isAdmin).toBe(true);
  });

  it("derives isAdmin=false when /v1/me roles do not include admin", async () => {
    mockBuildPrincipal.mockResolvedValue({ userId: "user_1", clerkUserId: "user_1", email: "person@example.com", roles: ["candidate"] });

    const { getOptionalViewer } = await import("./queries");
    const viewer = await getOptionalViewer();
    expect(viewer).not.toBeNull();
    expect(viewer?.isAdmin).toBe(false);
  });

  it("fails closed to isAdmin=false when /v1/me rejects", async () => {
    mockBuildPrincipal.mockRejectedValue(new Error("network error"));

    const { getOptionalViewer } = await import("./queries");
    const viewer = await getOptionalViewer();
    expect(viewer).not.toBeNull();
    expect(viewer?.isAdmin).toBe(false);
  });
});

describe("getOptionalViewer (admin fallback db_unavailable logging)", () => {
  let consoleWarnSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY = "pk_test_123";
    process.env.CLERK_SECRET_KEY = "sk_test_123";
    setupClerkMocks();
    consoleWarnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    consoleWarnSpy.mockRestore();
  });

  it("emits viewer.admin.db_unavailable with failureCategory when buildPrincipal throws database_unavailable", async () => {
    const dbErr = Object.assign(new Error("The database could not be reached."), {
      code: "database_unavailable",
      failureCategory: "env_missing",
    });
    mockBuildPrincipal.mockRejectedValue(dbErr);

    const { getOptionalViewer } = await import("./queries");
    const viewer = await getOptionalViewer();
    expect(viewer).not.toBeNull();
    expect(viewer?.isAdmin).toBe(false);
    const dbUnavailableCall = findLogCall(consoleWarnSpy.mock.calls, "viewer.admin.db_unavailable");
    expect(dbUnavailableCall).toBeDefined();
    expect(dbUnavailableCall?.failureCategory).toBe("env_missing");
  });

  it("does not emit viewer.admin.db_unavailable for non-db errors", async () => {
    mockBuildPrincipal.mockRejectedValue(new Error("network error"));

    const { getOptionalViewer } = await import("./queries");
    const viewer = await getOptionalViewer();
    expect(viewer).not.toBeNull();
    expect(viewer?.isAdmin).toBe(false);
    const dbUnavailableCall = findLogCall(consoleWarnSpy.mock.calls, "viewer.admin.db_unavailable");
    expect(dbUnavailableCall).toBeUndefined();
  });
});

describe("getOptionalViewer (clerk metadata primary)", () => {
  let consoleInfoSpy: ReturnType<typeof vi.spyOn>;
  let consoleWarnSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY = "pk_test_123";
    process.env.CLERK_SECRET_KEY = "sk_test_123";
    consoleInfoSpy = vi.spyOn(console, "info").mockImplementation(() => {});
    consoleWarnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    consoleInfoSpy.mockRestore();
    consoleWarnSpy.mockRestore();
  });

  it("isAdmin=true from metadata adminRole=admin, skips /v1/me", async () => {
    setupClerkMocks({ adminRole: "admin" });
    mockBuildPrincipal.mockResolvedValue({ userId: "user_1", clerkUserId: "user_1", email: "", roles: ["candidate"] });

    const { getOptionalViewer } = await import("./queries");
    const viewer = await getOptionalViewer();
    expect(viewer).not.toBeNull();
    expect(viewer?.isAdmin).toBe(true);
    expect(mockBuildPrincipal).not.toHaveBeenCalled();
  });

  it("isAdmin=false from metadata adminRole=not_admin, skips /v1/me even if API would say admin", async () => {
    setupClerkMocks({ adminRole: "not_admin" });
    mockBuildPrincipal.mockResolvedValue({ userId: "user_1", clerkUserId: "user_1", email: "", roles: ["admin"] });

    const { getOptionalViewer } = await import("./queries");
    const viewer = await getOptionalViewer();
    expect(viewer).not.toBeNull();
    expect(viewer?.isAdmin).toBe(false);
    expect(mockBuildPrincipal).not.toHaveBeenCalled();
  });

  it("falls back to /v1/me when metadata adminRole is malformed (number)", async () => {
    setupClerkMocks({ adminRole: 42 });
    mockBuildPrincipal.mockResolvedValue({ userId: "user_1", clerkUserId: "user_1", email: "", roles: ["admin"] });

    const { getOptionalViewer } = await import("./queries");
    const viewer = await getOptionalViewer();
    expect(viewer).not.toBeNull();
    expect(viewer?.isAdmin).toBe(true);
    expect(mockBuildPrincipal).toHaveBeenCalled();
  });

  it("falls back to /v1/me when metadata adminRole is unknown string", async () => {
    setupClerkMocks({ adminRole: "superuser" });
    mockBuildPrincipal.mockResolvedValue({ userId: "user_1", clerkUserId: "user_1", email: "", roles: ["candidate"] });

    const { getOptionalViewer } = await import("./queries");
    const viewer = await getOptionalViewer();
    expect(viewer?.isAdmin).toBe(false);
    expect(mockBuildPrincipal).toHaveBeenCalled();
  });

  it("emits viewer.admin.resolved with source=clerk_metadata_admin_role on primary path", async () => {
    setupClerkMocks({ adminRole: "admin" });
    mockBuildPrincipal.mockResolvedValue({ userId: "user_1", clerkUserId: "user_1", email: "", roles: [] });

    const { getOptionalViewer } = await import("./queries");
    await getOptionalViewer();
    const resolvedCall = findLogCall(consoleInfoSpy.mock.calls, "viewer.admin.resolved");
    expect(resolvedCall).toBeDefined();
    expect(resolvedCall?.source).toBe("clerk_metadata_admin_role");
  });

  it("falls back to DB and emits viewer.admin.resolved with source=db_user_roles when metadata is absent", async () => {
    setupClerkMocks({});
    mockBuildPrincipal.mockResolvedValue({ userId: "user_1", clerkUserId: "user_1", email: "", roles: ["admin"] });

    const { getOptionalViewer } = await import("./queries");
    await getOptionalViewer();
    const resolvedCall = findLogCall(consoleInfoSpy.mock.calls, "viewer.admin.resolved");
    expect(resolvedCall).toBeDefined();
    expect(resolvedCall?.source).toBe("db_user_roles");
  });
});

describe("getOptionalViewer (json source)", () => {
  beforeEach(() => {

    process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY = "pk_test_123";
    process.env.CLERK_SECRET_KEY = "sk_test_123";
    setupClerkMocks();
  });

  it("still calls /v1/me for admin role check and derives isAdmin", async () => {
    mockBuildPrincipal.mockResolvedValue({ userId: "user_1", clerkUserId: "user_1", email: "person@example.com", roles: ["candidate"] });

    const { getOptionalViewer } = await import("./queries");
    const viewer = await getOptionalViewer();
    expect(viewer).not.toBeNull();
    expect(viewer?.isAdmin).toBe(false);
  });

  it("derives isAdmin=true from /v1/me even in json mode", async () => {
    mockBuildPrincipal.mockResolvedValue({ userId: "user_1", clerkUserId: "user_1", email: "admin@example.com", roles: ["admin"] });

    const { getOptionalViewer } = await import("./queries");
    const viewer = await getOptionalViewer();
    expect(viewer).not.toBeNull();
    expect(viewer?.isAdmin).toBe(true);
  });
});
describe("getViewer (fail-closed on Clerk throw)", () => {
  let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY = "pk_test_123";
    process.env.CLERK_SECRET_KEY = "sk_test_123";
    setupClerkMocks();
    consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    consoleErrorSpy.mockRestore();
  });

  it("returns infrastructure_error and logs viewer.lookup.failed when auth() throws", async () => {
    mockAuth.mockReset();
    mockAuth.mockRejectedValueOnce(new Error("auth failed"));

    const { getViewer } = await import("./queries");
    const result = await getViewer();
    expect(result.kind).toBe("infrastructure_error");
    expect(consoleErrorSpy).toHaveBeenCalled();
    const firstArg = consoleErrorSpy.mock.calls[0]?.[0];
    const ctx = consoleErrorSpy.mock.calls[0]?.[1] as { stage: string };
    expect(firstArg).toBe("viewer.lookup.failed");
    expect(ctx.stage).toBe("auth");
  });

  it("returns infrastructure_error and logs stage=currentuser with status when currentUser() throws 401", async () => {
    mockAuth.mockReset();
    mockCurrentUser.mockReset();
    mockAuth.mockResolvedValueOnce({ userId: "user_1" });
    mockCurrentUser.mockRejectedValueOnce(Object.assign(new Error("clerk 401"), { status: 401 }));

    const { getViewer } = await import("./queries");
    const result = await getViewer();
    expect(result.kind).toBe("infrastructure_error");
    const firstArg = consoleErrorSpy.mock.calls[0]?.[0];
    const ctx = consoleErrorSpy.mock.calls[0]?.[1] as { stage: string; status: number | null };
    expect(firstArg).toBe("viewer.lookup.failed");
    expect(ctx.stage).toBe("currentUser");
    expect(ctx.status).toBe(401);
  });

  it("returns infrastructure_error and logs stage=syncClerk when syncClerk() throws", async () => {
    mockAuth.mockReset();
    mockCurrentUser.mockReset();
    mockSyncClerk.mockReset();
    mockAuth.mockResolvedValueOnce({ userId: "user_1" });
    mockCurrentUser.mockResolvedValueOnce({
      primaryEmailAddress: { emailAddress: "admin@example.com" },
      emailAddresses: [{ emailAddress: "admin@example.com" }],
      fullName: "Admin",
      firstName: "Admin",
    });
    mockSyncClerk.mockRejectedValueOnce(new Error("sync failed"));

    const { getViewer } = await import("./queries");
    const result = await getViewer();
    expect(result.kind).toBe("infrastructure_error");
    const firstArg = consoleErrorSpy.mock.calls[0]?.[0];
    const ctx = consoleErrorSpy.mock.calls[0]?.[1] as { stage: string };
    expect(firstArg).toBe("viewer.lookup.failed");
    expect(ctx.stage).toBe("syncClerk");
  });
});