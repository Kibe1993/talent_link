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

import { GET as dashboardGET } from "@/app/api/v1/candidates/dashboard/route";
import { GET as candidateGET } from "@/app/api/v1/candidates/[id]/route";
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

const CANDIDATE_ID = "00000000-0000-1000-8000-0000000000c1";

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

function seedCandidateProfile(pool: FakePool): void {
  pool.when("FROM candidate_profiles WHERE user_id", () => [{
    id: CANDIDATE_ID,
    user_id: "00000000-0000-1000-8000-000000000002",
    name: "Jane",
    headline: "Developer",
    field: "Engineering",
    qualification: "BSc",
    years: 5,
    availability: "open",
    rate_label: "100k",
    bio: "Dev bio",
    skills: ["Go", "React"],
    phone: "0700123456",
    email: "jane@example.com",
    profile_status: "active",
    visibility: "public",
    verification_status: "verified",
    premium_category: null,
    profile_completion: 80,
    county_id: null,
    industry_id: null,
    occupation_id: null,
    last_updated_at: new Date(),
    created_at: new Date(),
  }]);
}

describe("GET /v1/candidates/dashboard — contract", () => {
  let pool: FakePool;

  beforeEach(() => {
    pool = createFakePool();
  });

  afterEach(() => vi.clearAllMocks());

  it("returns 200 with dashboard for candidate", async () => {
    const seed = candidatePrincipal();
    setupAuth(seed);
    setupPool(pool, seed);
    seedCandidateProfile(pool);
    pool.when("count", () => [{ count: 0 }]);

    const res = await dashboardGET();
    expect(res.status).toBe(200);
    const body = await readJson(res);
    expect(body).toMatchObject({ profile: { name: "Jane" } });
  });

  it("returns 403 for employer", async () => {
    const seed = employerPrincipal();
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

  it("returns 404 when candidate profile missing", async () => {
    const seed = candidatePrincipal();
    setupAuth(seed);
    setupPool(pool, seed);
    pool.when("FROM candidate_profiles WHERE user_id", () => []);

    const res = await dashboardGET();
    expect(res.status).toBe(404);
    const problem = await readProblem(res);
    expect(problem?.code).toBe("not_found");
  });
});

describe("GET /v1/candidates/[id] — contract (tier gating)", () => {
  let pool: FakePool;

  beforeEach(() => {
    pool = createFakePool();
  });

  afterEach(() => vi.clearAllMocks());

  it("returns 200 with gated fields for anonymous viewer (Bronze)", async () => {
    setupAuth(null);
    setupPool(pool, null);
    pool.when("FROM candidate_profiles WHERE id", () => [{
      id: CANDIDATE_ID,
      user_id: "u1",
      name: "Jane",
      headline: "Dev",
      field: "Eng",
      qualification: "BSc",
      years: 5,
      availability: "open",
      rate_label: "100k",
      bio: "bio",
      skills: ["Go"],
      phone: "0700",
      email: "j@x.com",
      profile_status: "active",
      visibility: "public",
      verification_status: "verified",
      premium_category: null,
      profile_completion: 80,
      county_id: null,
      industry_id: null,
      occupation_id: null,
      last_updated_at: new Date(),
      created_at: new Date(),
    }]);

    const res = await candidateGET(
      buildNextRequest("GET", `/v1/candidates/${CANDIDATE_ID}`),
      { params: Promise.resolve({ id: CANDIDATE_ID }) },
    );
    expect(res.status).toBe(200);
    const body = (await readJson(res)) as Record<string, unknown>;
    expect(body.skills).toEqual([]);
    expect(body.years).toBe(0);
  });

  it("returns 404 for non-existent candidate", async () => {
    setupAuth(null);
    setupPool(pool, null);
    pool.when("FROM candidate_profiles WHERE id", () => []);

    const res = await candidateGET(
      buildNextRequest("GET", `/v1/candidates/${CANDIDATE_ID}`),
      { params: Promise.resolve({ id: CANDIDATE_ID }) },
    );
    expect(res.status).toBe(404);
  });
});