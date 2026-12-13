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

import { POST as unlockPOST } from "@/app/api/v1/entitlements/unlock/route";
import { GET as activeGET } from "@/app/api/v1/entitlements/active/route";
import { GET as unlockedGET } from "@/app/api/v1/entitlements/unlocked/route";
import { entitlementsService } from "@/lib/server/services/entitlements.service";
import { settlementService } from "@/lib/server/services/settlement.service";
import { createFakePool, type FakePool } from "@/tests/helpers/mock-pool";
import {
  employerPrincipal,
  candidatePrincipal,
  clerkSession,
  clerkUser,
  seedPrincipalQueries,
  type PrincipalSeed,
} from "@/tests/helpers/principals";
import { buildNextRequest, readProblem, readJson } from "@/tests/helpers/request";

const EMPLOYER_ID = "00000000-0000-1000-8000-0000000000a1";
const CANDIDATE_ID = "00000000-0000-1000-8000-0000000000c1";
const ENTITLEMENT_ID = "00000000-0000-1000-8000-0000000000e1";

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
  mocks.withTransaction.mockImplementation(async (cb: (tx: { query: FakePool["query"] }) => Promise<unknown>) => {
    return cb({ query: pool.query });
  });
  if (seed) {
    seedPrincipalQueries(pool, seed);
  }
}

function seedEmployerProfile(pool: FakePool, employerId: string = EMPLOYER_ID): void {
  pool.when(
    "FROM employer_profiles WHERE user_id",
    () => [{ id: employerId, user_id: "x", organization: "Acme", account_status: "active" }],
  );
}

function seedActiveEntitlement(
  pool: FakePool,
  opts: { unlockLimit: number; unlocksUsed: number; expired?: boolean },
): void {
  const expiresAt = opts.expired
    ? new Date(Date.now() - 86400000)
    : new Date(Date.now() + 30 * 86400000);
  pool.when("FOR UPDATE", () => [
    {
      id: ENTITLEMENT_ID,
      employer_id: EMPLOYER_ID,
      package_id: null,
      payment_id: null,
      amount_cents: 5000,
      currency: "KES",
      status: "active",
      unlocks_used: opts.unlocksUsed,
      unlock_limit: opts.unlockLimit,
      starts_at: new Date(),
      expires_at: expiresAt,
      created_at: new Date(),
      updated_at: new Date(),
    },
  ]);
}

describe("POST /v1/entitlements/unlock — contract", () => {
  let pool: FakePool;

  beforeEach(() => {
    pool = createFakePool();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("returns 200 on successful unlock", async () => {
    const seed = employerPrincipal();
    setupAuth(seed);
    setupPool(pool, seed);
    seedEmployerProfile(pool);
    seedActiveEntitlement(pool, { unlockLimit: 5, unlocksUsed: 1 });
    pool.when("SELECT 1 FROM unlocked_contacts", () => []);
    pool.when("INSERT INTO unlocked_contacts", () => [
      { id: "uc1", employer_id: EMPLOYER_ID, candidate_id: CANDIDATE_ID, entitlement_id: ENTITLEMENT_ID, unlocked_at: new Date() },
    ]);
    pool.when("UPDATE entitlements SET unlocks_used", () => []);
    pool.when("SELECT phone, email FROM candidate_profiles", () => [
      { phone: "0700123456", email: "jane@example.com" },
    ]);

    const res = await unlockPOST(buildNextRequest("POST", "/v1/entitlements/unlock", { body: { candidateId: CANDIDATE_ID } }));
    expect(res.status).toBe(200);
    const body = await readJson(res);
    expect(body).toMatchObject({ contact: { phone: "0700123456", email: "jane@example.com" } });
  });

  it("returns 200 without decrementing when already unlocked (idempotent)", async () => {
    const seed = employerPrincipal();
    setupAuth(seed);
    setupPool(pool, seed);
    seedEmployerProfile(pool);
    seedActiveEntitlement(pool, { unlockLimit: 5, unlocksUsed: 2 });
    pool.when("SELECT 1 FROM unlocked_contacts", () => [{ "?column?": 1 }]);
    pool.when("SELECT phone, email FROM candidate_profiles", () => [
      { phone: "0700123456", email: "jane@example.com" },
    ]);

    const res = await unlockPOST(buildNextRequest("POST", "/v1/entitlements/unlock", { body: { candidateId: CANDIDATE_ID } }));
    expect(res.status).toBe(200);
    const body = await readJson(res);
    expect(body).toMatchObject({ remaining: 3 });
  });

  it("returns 403 no_active_entitlement when employer has no active entitlement", async () => {
    const seed = employerPrincipal();
    setupAuth(seed);
    setupPool(pool, seed);
    seedEmployerProfile(pool);
    pool.when("FOR UPDATE", () => []);

    const res = await unlockPOST(buildNextRequest("POST", "/v1/entitlements/unlock", { body: { candidateId: CANDIDATE_ID } }));
    expect(res.status).toBe(403);
    const problem = await readProblem(res);
    expect(problem?.code).toBe("no_active_entitlement");
  });

  it("returns 402 unlock_limit_reached when entitlement is exhausted", async () => {
    const seed = employerPrincipal();
    setupAuth(seed);
    setupPool(pool, seed);
    seedEmployerProfile(pool);
    seedActiveEntitlement(pool, { unlockLimit: 5, unlocksUsed: 5 });
    pool.when(/SELECT 1 FROM unlocked_contacts/i, () => []);

    const res = await unlockPOST(buildNextRequest("POST", "/v1/entitlements/unlock", { body: { candidateId: CANDIDATE_ID } }));
    expect(res.status).toBe(402);
    const problem = await readProblem(res);
    expect(problem?.code).toBe("unlock_limit_reached");
  });

  it("returns 403 entitlement_expired when entitlement is expired", async () => {
    const seed = employerPrincipal();
    setupAuth(seed);
    setupPool(pool, seed);
    seedEmployerProfile(pool);
    seedActiveEntitlement(pool, { unlockLimit: 5, unlocksUsed: 1, expired: true });
    pool.when(/SELECT 1 FROM unlocked_contacts/i, () => []);

    const res = await unlockPOST(buildNextRequest("POST", "/v1/entitlements/unlock", { body: { candidateId: CANDIDATE_ID } }));
    expect(res.status).toBe(403);
    const problem = await readProblem(res);
    expect(problem?.code).toBe("entitlement_expired");
  });

  it("returns 404 not_found when employer profile does not exist", async () => {
    const seed = employerPrincipal();
    setupAuth(seed);
    setupPool(pool, seed);
    pool.when(/SELECT .* FROM employer_profiles WHERE user_id/i, () => []);

    const res = await unlockPOST(buildNextRequest("POST", "/v1/entitlements/unlock", { body: { candidateId: CANDIDATE_ID } }));
    expect(res.status).toBe(404);
    const problem = await readProblem(res);
    expect(problem?.code).toBe("not_found");
  });

  it("returns 400 invalid_request on malformed body", async () => {
    const seed = employerPrincipal();
    setupAuth(seed);
    setupPool(pool, seed);
    seedEmployerProfile(pool);

    const req = new Request("http://localhost:3000/v1/entitlements/unlock", {
      method: "POST",
      body: "not json",
      headers: { "Content-Type": "application/json" },
    });
    const res = await unlockPOST(req as never);
    expect(res.status).toBe(400);
  });

  it("returns 400 on missing candidateId", async () => {
    const seed = employerPrincipal();
    setupAuth(seed);
    setupPool(pool, seed);
    seedEmployerProfile(pool);

    const res = await unlockPOST(buildNextRequest("POST", "/v1/entitlements/unlock", { body: {} }));
    expect(res.status).toBe(400);
  });

  it("returns 401 when unauthenticated", async () => {
    setupAuth(null);
    setupPool(pool, null);

    const res = await unlockPOST(buildNextRequest("POST", "/v1/entitlements/unlock", { body: { candidateId: CANDIDATE_ID } }));
    expect(res.status).toBe(401);
    const problem = await readProblem(res);
    expect(problem?.code).toBe("unauthorized");
  });

  it("returns 403 when candidate tries to unlock", async () => {
    const seed = candidatePrincipal();
    setupAuth(seed);
    setupPool(pool, seed);

    const res = await unlockPOST(buildNextRequest("POST", "/v1/entitlements/unlock", { body: { candidateId: CANDIDATE_ID } }));
    expect(res.status).toBe(403);
    const problem = await readProblem(res);
    expect(problem?.code).toBe("forbidden");
  });
});

describe("GET /v1/entitlements/active — contract", () => {
  let pool: FakePool;

  beforeEach(() => {
    pool = createFakePool();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("returns 200 with entitlement when active", async () => {
    const seed = employerPrincipal();
    setupAuth(seed);
    setupPool(pool, seed);
    seedEmployerProfile(pool);
    pool.when(
      /SELECT id, employer_id, unlock_limit, unlocks_used, expires_at\s+FROM entitlements/i,
      () => [
        { id: ENTITLEMENT_ID, employer_id: EMPLOYER_ID, unlock_limit: 5, unlocks_used: 2, expires_at: new Date(Date.now() + 30 * 86400000) },
      ],
    );

    const res = await activeGET();
    expect(res.status).toBe(200);
    const body = await readJson(res);
    expect(body).toMatchObject({ id: ENTITLEMENT_ID, unlock_limit: 5, unlocks_used: 2 });
  });

  it("returns 404 when no active entitlement (Go baseline)", async () => {
    const seed = employerPrincipal();
    setupAuth(seed);
    setupPool(pool, seed);
    seedEmployerProfile(pool);
    pool.when(
      /SELECT id, employer_id, unlock_limit, unlocks_used, expires_at\s+FROM entitlements/i,
      () => [],
    );

    const res = await activeGET();
    expect(res.status).toBe(404);
    const problem = await readProblem(res);
    expect(problem?.code).toBe("not_found");
  });

  it("returns 404 when employer profile missing", async () => {
    const seed = employerPrincipal();
    setupAuth(seed);
    setupPool(pool, seed);
    pool.when(/SELECT .* FROM employer_profiles WHERE user_id/i, () => []);

    const res = await activeGET();
    expect(res.status).toBe(404);
  });

  it("returns 401 when unauthenticated", async () => {
    setupAuth(null);
    setupPool(pool, null);

    const res = await activeGET();
    expect(res.status).toBe(401);
  });

  it("returns 403 when candidate accesses employer endpoint", async () => {
    const seed = candidatePrincipal();
    setupAuth(seed);
    setupPool(pool, seed);

    const res = await activeGET();
    expect(res.status).toBe(403);
  });
});

describe("GET /v1/entitlements/unlocked — contract", () => {
  let pool: FakePool;

  beforeEach(() => {
    pool = createFakePool();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("returns 200 with contacts list", async () => {
    const seed = employerPrincipal();
    setupAuth(seed);
    setupPool(pool, seed);
    seedEmployerProfile(pool);
    pool.when(
      /SELECT uc\.id, uc\.candidate_id, uc\.unlocked_at/i,
      () => [
        { id: "uc1", candidate_id: CANDIDATE_ID, unlocked_at: new Date(), name: "Jane", headline: "Dev", phone: "0700", email: "j@x.com" },
      ],
    );

    const res = await unlockedGET();
    expect(res.status).toBe(200);
    const body = await readJson(res);
    expect(body).toMatchObject({ contacts: [{ name: "Jane", headline: "Dev" }] });
  });

  it("returns 200 with empty contacts list", async () => {
    const seed = employerPrincipal();
    setupAuth(seed);
    setupPool(pool, seed);
    seedEmployerProfile(pool);
    pool.when(/SELECT uc\.id, uc\.candidate_id, uc\.unlocked_at/i, () => []);

    const res = await unlockedGET();
    expect(res.status).toBe(200);
    const body = await readJson(res);
    expect(body).toMatchObject({ contacts: [] });
  });

  it("returns 404 when employer profile missing", async () => {
    const seed = employerPrincipal();
    setupAuth(seed);
    setupPool(pool, seed);
    pool.when(/SELECT .* FROM employer_profiles WHERE user_id/i, () => []);

    const res = await unlockedGET();
    expect(res.status).toBe(404);
  });

  it("returns 401 when unauthenticated", async () => {
    setupAuth(null);
    setupPool(pool, null);

    const res = await unlockedGET();
    expect(res.status).toBe(401);
  });

  it("returns 403 when candidate accesses employer endpoint", async () => {
    const seed = candidatePrincipal();
    setupAuth(seed);
    setupPool(pool, seed);

    const res = await unlockedGET();
    expect(res.status).toBe(403);
  });
});
describe("unlock after settlement — contract", () => {
  let pool: FakePool;

  beforeEach(() => {
    pool = createFakePool();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("entitlementsService.unlock succeeds after settlementService.settlePayment", async () => {
    const seed = employerPrincipal();
    setupAuth(seed);
    setupPool(pool, seed);
    seedEmployerProfile(pool);

    const pkg = {
      id: "pkg-1", name: "Starter", description: "", price_cents: 5000, currency: "KES",
      access_duration_days: 30, contact_unlock_limit: 5, permitted_features: [],
      package_type: "employer", active: true, created_at: new Date(), updated_at: new Date(), deleted_at: null,
    };
    const pendingPayment = {
      id: "pay-1", employer_id: EMPLOYER_ID, package_id: "pkg-1", provider: "mpesa",
      provider_ref: "ck-1", status: "pending", amount_cents: 5000, currency: "KES",
      phone: "0700", paid_at: null, created_at: new Date(), updated_at: new Date(),
    };
    const settledPayment = { ...pendingPayment, status: "paid", paid_at: new Date() };
    const entitlement = {
      id: ENTITLEMENT_ID, employer_id: EMPLOYER_ID, package_id: "pkg-1", payment_id: "pay-1",
      amount_cents: 5000, currency: "KES", status: "active", unlocks_used: 0, unlock_limit: 5,
      starts_at: new Date(), expires_at: new Date(Date.now() + 30 * 86400000),
      created_at: new Date(), updated_at: new Date(),
    };

    pool.when("FROM packages WHERE id", () => [pkg]);
    pool.when("FROM payments WHERE id = $1", () => [pendingPayment]);
    pool.when("UPDATE payments SET status", () => [settledPayment]);
    pool.when("INSERT INTO entitlements", () => [entitlement]);

    const settleResult = await settlementService.settlePayment({
      paymentId: "pay-1", provider: "mpesa", result: "approved",
      packageId: "pkg-1", employerId: EMPLOYER_ID, amountCents: 5000,
      currency: "KES", providerRef: "ck-1",
    });
    expect(settleResult.ok).toBe(true);

    pool.when("FOR UPDATE", () => [entitlement]);
    pool.when("SELECT 1 FROM unlocked_contacts", () => []);
    pool.when("INSERT INTO unlocked_contacts", () => [
      { id: "uc-1", employer_id: EMPLOYER_ID, candidate_id: CANDIDATE_ID, entitlement_id: ENTITLEMENT_ID, unlocked_at: new Date() },
    ]);
    pool.when("UPDATE entitlements SET unlocks_used", () => []);
    pool.when("SELECT phone, email FROM candidate_profiles", () => [
      { phone: "0700123456", email: "jane@example.com" },
    ]);

    const unlockResult = await entitlementsService.unlock(seed.clerkUserId, CANDIDATE_ID);
    expect(unlockResult.contact).toEqual({ phone: "0700123456", email: "jane@example.com" });
    expect(unlockResult.remaining).toBe(4);
  });

  it("entitlementsService.unlock fails with no_active_entitlement before settlement", async () => {
    const seed = employerPrincipal();
    setupAuth(seed);
    setupPool(pool, seed);
    seedEmployerProfile(pool);
    pool.when("FOR UPDATE", () => []);

    await expect(entitlementsService.unlock(seed.clerkUserId, CANDIDATE_ID))
      .rejects.toMatchObject({ code: "no_active_entitlement" });
  });
});