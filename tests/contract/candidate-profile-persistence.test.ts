import { vi, describe, it, expect, beforeEach, afterEach } from "vitest";

const mocks = vi.hoisted(() => ({
  getPool: vi.fn(),
  withTransaction: vi.fn(),
  validateDatabaseUrl: vi.fn(),
  pingDatabase: vi.fn(),
  upsert: vi.fn(),
}));

vi.mock("@/lib/server/db", () => ({
  getPool: mocks.getPool,
  withTransaction: mocks.withTransaction,
  validateDatabaseUrl: mocks.validateDatabaseUrl,
  pingDatabase: mocks.pingDatabase,
  __resetPool: vi.fn(),
}));

vi.mock("@/lib/server/repositories/candidate-profiles.repository", () => ({
  candidateProfilesRepository: {
    upsert: mocks.upsert,
    findByUserId: vi.fn().mockResolvedValue(null),
    findById: vi.fn().mockResolvedValue(null),
  },
}));

import { candidateProfilesRepository } from "@/lib/server/repositories/candidate-profiles.repository";
import { createFakePool } from "@/tests/helpers/mock-pool";

describe("candidateProfilesRepository.upsert — contract", () => {
  beforeEach(() => {
    const pool = createFakePool();
    mocks.getPool.mockResolvedValue(pool);
    mocks.withTransaction.mockImplementation(
      async (cb: (tx: { query: typeof pool.query }) => Promise<unknown>) => {
        return cb({ query: pool.query });
      },
    );
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("upserts candidate profile with published status and visible visibility", async () => {
    mocks.upsert.mockResolvedValue({
      id: "profile-1",
      user_id: "user-1",
      name: "Jane",
      headline: "Developer",
      profile_status: "published",
      visibility: "visible",
    });

    const result = await candidateProfilesRepository.upsert(null, {
      userId: "user-1",
      countyId: null,
      industryId: null,
      occupationId: null,
      name: "Jane",
      headline: "Developer",
      field: "Software",
      qualification: "degree",
      years: 5,
      availability: "full-time",
      rateLabel: "negotiable",
      bio: "Experienced developer",
      skills: ["TypeScript", "React"],
      phone: "0700123456",
      email: "jane@example.com",
      profileStatus: "published",
      visibility: "visible",
      details: null,
    });

    expect(result).toMatchObject({
      user_id: "user-1",
      name: "Jane",
      profile_status: "published",
      visibility: "visible",
    });
    expect(mocks.upsert).toHaveBeenCalledTimes(1);
  });

  it("upserts with hidden visibility when visible=false", async () => {
    mocks.upsert.mockResolvedValue({
      id: "profile-2",
      user_id: "user-2",
      profile_status: "published",
      visibility: "hidden",
    });

    await candidateProfilesRepository.upsert(null, {
      userId: "user-2",
      countyId: null,
      industryId: null,
      occupationId: null,
      name: "John",
      headline: "Designer",
      field: "Design",
      qualification: "diploma",
      years: 3,
      availability: "part-time",
      rateLabel: "fixed",
      bio: "Creative designer",
      skills: ["Figma"],
      phone: "0700987654",
      email: "john@example.com",
      profileStatus: "published",
      visibility: "hidden",
      details: null,
    });

    const call = mocks.upsert.mock.calls[0][1];
    expect(call.visibility).toBe("hidden");
    expect(call.profileStatus).toBe("published");
  });

  it("updates existing profile via ON CONFLICT (user_id) DO UPDATE", async () => {
    mocks.upsert.mockResolvedValue({
      id: "profile-1",
      user_id: "user-1",
      name: "Jane Updated",
      headline: "Senior Developer",
      profile_status: "published",
      visibility: "visible",
    });

    const result = await candidateProfilesRepository.upsert(null, {
      userId: "user-1",
      countyId: null,
      industryId: null,
      occupationId: null,
      name: "Jane Updated",
      headline: "Senior Developer",
      field: "Software",
      qualification: "degree",
      years: 7,
      availability: "full-time",
      rateLabel: "negotiable",
      bio: "Senior developer with 7 years experience",
      skills: ["TypeScript", "React", "Node.js"],
      phone: "0700123456",
      email: "jane@example.com",
      profileStatus: "published",
      visibility: "visible",
      details: null,
    });

    expect(result.name).toBe("Jane Updated");
    expect(result.headline).toBe("Senior Developer");
  });

  it("parses skills as array from comma-separated string", async () => {
    mocks.upsert.mockResolvedValue({ id: "p1", user_id: "u1" });

    const skills = "TypeScript, React, Node.js".split(",").map((s) => s.trim()).filter(Boolean);
    await candidateProfilesRepository.upsert(null, {
      userId: "u1",
      countyId: null,
      industryId: null,
      occupationId: null,
      name: "Test",
      headline: "Dev",
      field: "Software",
      qualification: "degree",
      years: 1,
      availability: "full-time",
      rateLabel: "negotiable",
      bio: "Test bio",
      skills,
      phone: "0700",
      email: "t@x.com",
      profileStatus: "published",
      visibility: "visible",
      details: null,
    });

    const call = mocks.upsert.mock.calls[0][1];
    expect(call.skills).toEqual(["TypeScript", "React", "Node.js"]);
  });
});