import { vi, describe, it, expect, beforeEach, afterEach } from "vitest";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  currentUser: vi.fn(),
  getPool: vi.fn(),
  withTransaction: vi.fn(),
  validateDatabaseUrl: vi.fn(),
  pingDatabase: vi.fn(),
}));

vi.mock("@clerk/nextjs/server", () => ({
  auth: mocks.auth,
  currentUser: mocks.currentUser,
}));

vi.mock("@/lib/server/db", () => ({
  getPool: mocks.getPool,
  withTransaction: mocks.withTransaction,
  validateDatabaseUrl: mocks.validateDatabaseUrl,
  pingDatabase: mocks.pingDatabase,
}));

import { GET as pingGET } from "@/app/api/v1/admin/ping/route";
import { GET as statsGET } from "@/app/api/v1/admin/stats/route";
import { GET as candidatesGET } from "@/app/api/v1/admin/candidates/route";
import { GET as employersGET } from "@/app/api/v1/admin/employers/route";
import { createFakePool, type FakePool } from "@/tests/helpers/mock-pool";
import {
  employerPrincipal,
  candidatePrincipal,
  adminPrincipal,
  clerkSession,
  clerkUser,
  seedPrincipalQueries,
  type PrincipalSeed,
} from "@/tests/helpers/principals";
import { readJson, readProblem, buildNextRequest } from "@/tests/helpers/request";

function setupAuth(seed: PrincipalSeed | null): void {
  if (seed === null) {
    mocks.auth.mockResolvedValue({ userId: null });
    mocks.currentUser.mockResolvedValue(null);
    return;
  }
  mocks.auth.mockResolvedValue(clerkSession(seed.clerkUserId));
  mocks.currentUser.mockResolvedValue(clerkUser(seed));
}

function setupPool(pool: FakePool, seed: PrincipalSeed | null): void {
  mocks.getPool.mockResolvedValue(pool);
  mocks.withTransaction.mockImplementation(async (cb: (tx: { query: FakePool["query"] }) => Promise<unknown>) => cb({ query: pool.query }));
  if (seed) seedPrincipalQueries(pool, seed);
}

describe("GET /v1/admin/ping — contract", () => {
  let pool: FakePool;

  beforeEach(() => {
    pool = createFakePool();
  });

  afterEach(() => vi.clearAllMocks());

  it("returns 200 {ok:true} for admin", async () => {
    const seed = adminPrincipal();
    setupAuth(seed);
    setupPool(pool, seed);

    const res = await pingGET();
    expect(res.status).toBe(200);
    expect(await readJson(res)).toMatchObject({ ok: true });
  });

  it("returns 403 for employer", async () => {
    const seed = employerPrincipal();
    setupAuth(seed);
    setupPool(pool, seed);

    const res = await pingGET();
    expect(res.status).toBe(403);
  });

  it("returns 401 when unauthenticated", async () => {
    setupAuth(null);
    setupPool(pool, null);

    const res = await pingGET();
    expect(res.status).toBe(401);
  });
});

describe("GET /v1/admin/stats — contract", () => {
  let pool: FakePool;

  beforeEach(() => {
    pool = createFakePool();
  });

  afterEach(() => vi.clearAllMocks());

  it("returns 200 with stats for admin", async () => {
    const seed = adminPrincipal();
    setupAuth(seed);
    setupPool(pool, seed);
    pool.when("SELECT count", () => [{ count: 5 }]);
    pool.when("SUM", () => [{ total: 50000 }]);

    const res = await statsGET();
    expect(res.status).toBe(200);
    const body = await readJson(res);
    expect(body).toBeDefined();
  });

  it("returns 403 for candidate", async () => {
    const seed = candidatePrincipal();
    setupAuth(seed);
    setupPool(pool, seed);

    const res = await statsGET();
    expect(res.status).toBe(403);
  });
});

describe("GET /v1/admin/candidates — contract", () => {
  let pool: FakePool;

  beforeEach(() => {
    pool = createFakePool();
  });

  afterEach(() => vi.clearAllMocks());

  it("returns 200 with candidate list for admin", async () => {
    const seed = adminPrincipal();
    setupAuth(seed);
    setupPool(pool, seed);
    pool.when("FROM candidate_profiles", () => [
      { id: "c1", name: "Jane", headline: "Dev", profile_status: "active" },
    ]);
    pool.when("SELECT count", () => [{ count: 1 }]);

    const res = await candidatesGET(buildNextRequest("GET", "/v1/admin/candidates"));
    expect(res.status).toBe(200);
  });

  it("returns 403 for non-admin", async () => {
    const seed = employerPrincipal();
    setupAuth(seed);
    setupPool(pool, seed);

    const res = await candidatesGET(buildNextRequest("GET", "/v1/admin/candidates"));
    expect(res.status).toBe(403);
  });
});

describe("GET /v1/admin/employers — contract", () => {
  let pool: FakePool;

  beforeEach(() => {
    pool = createFakePool();
  });

  afterEach(() => vi.clearAllMocks());

  it("returns 200 with employer list for admin", async () => {
    const seed = adminPrincipal();
    setupAuth(seed);
    setupPool(pool, seed);
    pool.when("FROM users", () => [
      { id: "e1", organization: "Acme", status: "active" },
    ]);

    const res = await employersGET(buildNextRequest("GET", "/v1/admin/employers"));
    expect(res.status).toBe(200);
  });

  it("returns 401 when unauthenticated", async () => {
    setupAuth(null);
    setupPool(pool, null);

    const res = await employersGET(buildNextRequest("GET", "/v1/admin/employers"));
    expect(res.status).toBe(401);
    const problem = await readProblem(res);
    expect(problem?.code).toBe("unauthorized");
  });
});