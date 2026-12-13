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

import { GET as healthGET } from "@/app/api/health/route";
import { GET as countiesGET } from "@/app/api/v1/counties/route";
import { GET as packagesGET } from "@/app/api/v1/packages/route";
import { createFakePool, type FakePool } from "@/tests/helpers/mock-pool";
import { readJson } from "@/tests/helpers/request";

describe("GET /health — contract", () => {
  afterEach(() => vi.clearAllMocks());

  it("returns 200 {status:ok} when DB reachable", async () => {
    mocks.pingDatabase.mockResolvedValue(true);
    const res = await healthGET();
    expect(res.status).toBe(200);
    expect(await readJson(res)).toMatchObject({ status: "ok" });
  });

  it("returns 503 when DB unreachable", async () => {
    mocks.pingDatabase.mockResolvedValue(false);
    const res = await healthGET();
    expect(res.status).toBe(503);
  });
});

describe("GET /v1/counties — contract", () => {
  let pool: FakePool;

  beforeEach(() => {
    pool = createFakePool();
    mocks.getPool.mockResolvedValue(pool);
  });

  afterEach(() => vi.clearAllMocks());

  it("returns 200 with 47 counties", async () => {
    const counties = Array.from({ length: 47 }, (_, i) => ({
      id: `county-${i + 1}`,
      name: `County ${i + 1}`,
    }));
    pool.when("FROM counties", () => counties);

    const res = await countiesGET();
    expect(res.status).toBe(200);
    const body = await readJson(res);
    expect(body).toHaveLength(47);
  });

  it("returns 200 with empty list when no counties", async () => {
    pool.when("FROM counties", () => []);
    const res = await countiesGET();
    expect(res.status).toBe(200);
    expect(await readJson(res)).toEqual([]);
  });
});

describe("GET /v1/packages — contract", () => {
  let pool: FakePool;

  beforeEach(() => {
    pool = createFakePool();
    mocks.getPool.mockResolvedValue(pool);
  });

  afterEach(() => vi.clearAllMocks());

  it("returns 200 with active packages", async () => {
    pool.when("FROM packages", () => [
      { id: "pkg-1", name: "Bronze", price_cents: 500, active: true },
      { id: "pkg-2", name: "Silver", price_cents: 1500, active: true },
    ]);

    const res = await packagesGET();
    expect(res.status).toBe(200);
    const body = await readJson(res);
    expect(body).toHaveLength(2);
  });

  it("returns 200 with empty list when no active packages", async () => {
    pool.when("FROM packages", () => []);
    const res = await packagesGET();
    expect(res.status).toBe(200);
    expect(await readJson(res)).toEqual([]);
  });
});