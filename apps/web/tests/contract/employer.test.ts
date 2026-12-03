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

import { GET as dashboardGET } from "@/app/api/v1/employers/dashboard/route";
import { GET as analyticsGET } from "@/app/api/v1/employers/analytics/route";
import { GET as trendsGET } from "@/app/api/v1/employers/analytics/trends/route";
import { createFakePool, type FakePool } from "@/tests/helpers/mock-pool";
import {
  employerPrincipal,
  candidatePrincipal,
  clerkSession,
  clerkUser,
  seedPrincipalQueries,
  type PrincipalSeed,
} from "@/tests/helpers/principals";
import { buildNextRequest, readJson, readProblem } from "@/tests/helpers/request";

const EMPLOYER_ID = "00000000-0000-1000-8000-0000000000a1";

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

function seedEmployerProfile(pool: FakePool): void {
  pool.when("FROM employer_profiles WHERE user_id", () => [{
    id: EMPLOYER_ID,
    user_id: "x",
    organization: "Acme",
    account_status: "active",
  }]);
}

describe("GET /v1/employers/dashboard — contract", () => {
  let pool: FakePool;

  beforeEach(() => {
    pool = createFakePool();
  });

  afterEach(() => vi.clearAllMocks());

  it("returns 200 with dashboard for employer", async () => {
    const seed = employerPrincipal();
    setupAuth(seed);
    setupPool(pool, seed);
    seedEmployerProfile(pool);
    pool.when("count", () => [{ count: 0 }]);
    pool.when("FROM payments", () => []);
    pool.when("FROM entitlements", () => []);

    const res = await dashboardGET();
    expect(res.status).toBe(200);
    const body = await readJson(res);
    expect(body).toMatchObject({ profile: { organization: "Acme" } });
  });

  it("returns 403 for candidate", async () => {
    const seed = candidatePrincipal();
    setupAuth(seed);
    setupPool(pool, seed);

    const res = await dashboardGET();
    expect(res.status).toBe(403);
  });

  it("returns 401 when unauthenticated", async () => {
    setupAuth(null);
    setupPool(pool, null);

    const res = await dashboardGET();
    expect(res.status).toBe(401);
  });

  it("returns 200 with empty stats when employer profile missing", async () => {
    const seed = employerPrincipal();
    setupAuth(seed);
    setupPool(pool, seed);
    pool.when("FROM employer_profiles WHERE user_id", () => []);

    const res = await dashboardGET();
    expect(res.status).toBe(200);
    const body = await readJson(res);
    expect(body).toMatchObject({
      profile: null,
      stats: {
        savedCount: 0,
        unlockedCount: 0,
        activeEntitlement: null,
      },
    });
  });
});

describe("GET /v1/employers/analytics — contract", () => {
  let pool: FakePool;

  beforeEach(() => {
    pool = createFakePool();
  });

  afterEach(() => vi.clearAllMocks());

  it("returns 200 with analytics for employer", async () => {
    const seed = employerPrincipal();
    setupAuth(seed);
    setupPool(pool, seed);
    seedEmployerProfile(pool);
    pool.when("count", () => [{ count: 0 }]);
    pool.when("FROM entitlements", () => []);

    const res = await analyticsGET();
    expect(res.status).toBe(200);
  });

  it("returns 403 for candidate", async () => {
    const seed = candidatePrincipal();
    setupAuth(seed);
    setupPool(pool, seed);

    const res = await analyticsGET();
    expect(res.status).toBe(403);
  });
});

describe("GET /v1/employers/analytics/trends — contract", () => {
  let pool: FakePool;

  beforeEach(() => {
    pool = createFakePool();
  });

  afterEach(() => vi.clearAllMocks());

  it("returns 200 with trends for employer (30d)", async () => {
    const seed = employerPrincipal();
    setupAuth(seed);
    setupPool(pool, seed);
    seedEmployerProfile(pool);
    pool.when("GROUP BY day", () => []);

    const res = await trendsGET(buildNextRequest("GET", "/v1/employers/analytics/trends?period=30d"));
    expect(res.status).toBe(200);
    const body = await readJson(res);
    expect(body).toMatchObject({ search: [], saves: [], unlocks: [] });
  });

  it("returns 403 for candidate", async () => {
    const seed = candidatePrincipal();
    setupAuth(seed);
    setupPool(pool, seed);

    const res = await trendsGET(buildNextRequest("GET", "/v1/employers/analytics/trends?period=30d"));
    expect(res.status).toBe(403);
  });
});