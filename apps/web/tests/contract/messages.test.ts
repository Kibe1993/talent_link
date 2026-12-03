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

import { POST as messagesPOST, GET as messagesGET } from "@/app/api/v1/messages/route";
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

function seedEmployerProfile(pool: FakePool): void {
  pool.when("FROM employer_profiles WHERE user_id", () => [{
    id: EMPLOYER_ID,
    user_id: "x",
    organization: "Acme",
    account_status: "active",
  }]);
}

describe("POST /v1/messages — contract", () => {
  let pool: FakePool;

  beforeEach(() => {
    pool = createFakePool();
  });

  afterEach(() => vi.clearAllMocks());

  it("returns 201 on successful send when contact unlocked", async () => {
    const seed = employerPrincipal();
    setupAuth(seed);
    setupPool(pool, seed);
    seedEmployerProfile(pool);
    pool.when("FROM unlocked_contacts", () => [{ id: "uc1" }]);
    pool.when("INSERT INTO messages", () => [{
      id: "msg-1",
      employer_id: EMPLOYER_ID,
      candidate_id: CANDIDATE_ID,
      sender_role: "employer",
      subject: "Hello",
      body: "Body",
      created_at: new Date(),
    }]);

    const res = await messagesPOST(buildNextRequest("POST", "/v1/messages", {
      body: { candidateId: CANDIDATE_ID, subject: "Hello", body: "Body" },
    }));
    expect(res.status).toBe(201);
  });

  it("returns 403 contact_not_unlocked when candidate not unlocked", async () => {
    const seed = employerPrincipal();
    setupAuth(seed);
    setupPool(pool, seed);
    seedEmployerProfile(pool);
    pool.when("FROM unlocked_contacts", () => []);

    const res = await messagesPOST(buildNextRequest("POST", "/v1/messages", {
      body: { candidateId: CANDIDATE_ID, subject: "Hello", body: "Body" },
    }));
    expect(res.status).toBe(403);
    const problem = await readProblem(res);
    expect(problem?.code).toBe("candidate_not_unlocked");
  });

  it("returns 400 on missing candidateId", async () => {
    const seed = employerPrincipal();
    setupAuth(seed);
    setupPool(pool, seed);
    seedEmployerProfile(pool);

    const res = await messagesPOST(buildNextRequest("POST", "/v1/messages", {
      body: { subject: "Hello", body: "Body" },
    }));
    expect(res.status).toBe(400);
  });

  it("returns 401 when unauthenticated", async () => {
    setupAuth(null);
    setupPool(pool, null);

    const res = await messagesPOST(buildNextRequest("POST", "/v1/messages", {
      body: { candidateId: CANDIDATE_ID, subject: "Hello", body: "Body" },
    }));
    expect(res.status).toBe(401);
  });

  it("returns 403 when candidate tries to send", async () => {
    const seed = candidatePrincipal();
    setupAuth(seed);
    setupPool(pool, seed);

    const res = await messagesPOST(buildNextRequest("POST", "/v1/messages", {
      body: { candidateId: CANDIDATE_ID, subject: "Hello", body: "Body" },
    }));
    expect(res.status).toBe(403);
  });
});

describe("GET /v1/messages — contract", () => {
  let pool: FakePool;

  beforeEach(() => {
    pool = createFakePool();
  });

  afterEach(() => vi.clearAllMocks());

  it("returns 200 with messages list for candidate", async () => {
    const seed = candidatePrincipal();
    setupAuth(seed);
    setupPool(pool, seed);
    pool.when("FROM messages", () => []);

    const res = await messagesGET(buildNextRequest("GET", "/v1/messages"));
    expect(res.status).toBe(200);
    const body = await readJson(res);
    expect(body).toMatchObject({ messages: [] });
  });

  it("returns 401 when unauthenticated", async () => {
    setupAuth(null);
    setupPool(pool, null);

    const res = await messagesGET(buildNextRequest("GET", "/v1/messages"));
    expect(res.status).toBe(401);
  });
});