import { vi, describe, it, expect, beforeEach, afterEach } from "vitest";

const mocks = vi.hoisted(() => ({
  search: vi.fn(),
  findByName: vi.fn(),
  marketplaceSearch: vi.fn(),
  getPool: vi.fn(),
}));

vi.mock("@/lib/server/repositories/candidate-profiles.repository", () => ({
  candidateProfilesRepository: {
    search: mocks.search,
    findByUserId: vi.fn().mockResolvedValue(null),
    findById: vi.fn().mockResolvedValue(null),
    upsert: vi.fn(),
    listDocuments: vi.fn().mockResolvedValue([]),
    createDocument: vi.fn(),
  },
}));

vi.mock("@/lib/server/repositories/counties.repository", () => ({
  countiesRepository: {
    findByName: mocks.findByName,
    listAll: vi.fn(),
  },
}));

vi.mock("@/lib/marketplace/store", () => ({
  marketplace: {
    search: mocks.marketplaceSearch,
    profile: vi.fn().mockResolvedValue(null),
    photo: vi.fn().mockResolvedValue(null),
    resume: vi.fn().mockResolvedValue(null),
    logo: vi.fn().mockResolvedValue(null),
    savedCandidateIdsFor: vi.fn().mockResolvedValue([]),
    viewer: vi.fn().mockResolvedValue(null),
    testimonies: vi.fn().mockResolvedValue([]),
    jobs: vi.fn().mockResolvedValue([]),
    profileForUser: vi.fn().mockResolvedValue(null),
  },
}));

vi.mock("@/lib/server/db", () => ({
  getPool: mocks.getPool,
  withTransaction: vi.fn(),
  validateDatabaseUrl: vi.fn(),
  pingDatabase: vi.fn(),
  __resetPool: vi.fn(),
}));

import { searchTalent } from "@/lib/marketplace/queries";
import type { CandidateProfileRow } from "@/lib/server/repositories/candidate-profiles.repository";

function makeRow(overrides: Partial<CandidateProfileRow> = {}): CandidateProfileRow {
  return {
    id: "profile-1",
    user_id: "user-1",
    county_id: null,
    industry_id: null,
    occupation_id: null,
    name: "Jane Doe",
    headline: "Electrician",
    field: "Electrical",
    qualification: "certificate",
    years: 5,
    availability: "full-time",
    rate_label: "negotiable",
    bio: "Experienced electrician",
    skills: ["wiring", "installation"],
    phone: "0700123456",
    email: "jane@example.com",
    profile_status: "published",
    visibility: "visible",
    verification_status: "verified",
    premium_category: "artisans",
    profile_completion: 80,
    details: null,
    last_updated_at: new Date(),
    created_at: new Date(),
    updated_at: new Date(),
    search_tsv: null,
    ...overrides,
  };
}

describe("searchTalent — FTS wiring", () => {
  const originalEnv = process.env.MARKETPLACE_FILE_STORE_FALLBACK;

  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.MARKETPLACE_FILE_STORE_FALLBACK;
  });

  afterEach(() => {
    if (originalEnv !== undefined) {
      process.env.MARKETPLACE_FILE_STORE_FALLBACK = originalEnv;
    } else {
      delete process.env.MARKETPLACE_FILE_STORE_FALLBACK;
    }
  });

  it("uses Supabase FTS search by default", async () => {
    mocks.search.mockResolvedValue([makeRow()]);

    const results = await searchTalent({ q: "electrician" });

    expect(mocks.search).toHaveBeenCalledTimes(1);
    expect(mocks.marketplaceSearch).not.toHaveBeenCalled();
    expect(results).toHaveLength(1);
    expect(results[0].name).toBe("Jane Doe");
  });

  it("passes FTS query to Supabase search", async () => {
    mocks.search.mockResolvedValue([]);

    await searchTalent({ q: "electrician nairobi" });

    const call = mocks.search.mock.calls[0];
    expect(call[0].query).toBe("electrician nairobi");
  });

  it("resolves county name to UUID via countiesRepository", async () => {
    mocks.findByName.mockResolvedValue({ id: "county-uuid-1", name: "Nairobi", code: "047" });
    mocks.search.mockResolvedValue([]);

    await searchTalent({ county: "Nairobi" });

    expect(mocks.findByName).toHaveBeenCalledWith("Nairobi");
    const call = mocks.search.mock.calls[0];
    expect(call[0].countyId).toBe("county-uuid-1");
  });

  it("passes null countyId when county name not found", async () => {
    mocks.findByName.mockResolvedValue(null);
    mocks.search.mockResolvedValue([]);

    await searchTalent({ county: "Unknown County" });

    const call = mocks.search.mock.calls[0];
    expect(call[0].countyId).toBeNull();
  });

  it("maps field, qualification, availability filters to Supabase search", async () => {
    mocks.search.mockResolvedValue([]);

    await searchTalent({ field: "Electrical", qualification: "certificate", availability: "full-time" });

    const call = mocks.search.mock.calls[0];
    expect(call[0].field).toBe("Electrical");
    expect(call[0].qualification).toBe("certificate");
    expect(call[0].availability).toBe("full-time");
  });

  it("passes pagination limit and offset", async () => {
    mocks.search.mockResolvedValue([]);

    await searchTalent({});

    const call = mocks.search.mock.calls[0];
    expect(call[1]).toBe(100);
    expect(call[2]).toBe(0);
  });

  it("falls back to file store when MARKETPLACE_FILE_STORE_FALLBACK=true", async () => {
    process.env.MARKETPLACE_FILE_STORE_FALLBACK = "true";
    mocks.marketplaceSearch.mockResolvedValue([]);

    await searchTalent({ q: "electrician" });

    expect(mocks.search).not.toHaveBeenCalled();
    expect(mocks.marketplaceSearch).toHaveBeenCalledTimes(1);
  });

  it("falls back to file store on Supabase error", async () => {
    mocks.search.mockRejectedValue(new Error("DB connection failed"));
    mocks.marketplaceSearch.mockResolvedValue([]);

    await searchTalent({ q: "electrician" });

    expect(mocks.search).toHaveBeenCalledTimes(1);
    expect(mocks.marketplaceSearch).toHaveBeenCalledTimes(1);
  });

  it("maps CandidateProfileRow to TalentCardData correctly", async () => {
    mocks.search.mockResolvedValue([
      makeRow({
        id: "p1",
        name: "John",
        headline: "Plumber",
        field: "Plumbing",
        premium_category: "artisans",
        rate_label: "Ksh 100+",
        years: 3,
        availability: "part-time",
        skills: ["pipes", "fixtures"],
      }),
    ]);

    const results = await searchTalent({});

    expect(results[0]).toMatchObject({
      id: "p1",
      name: "John",
      headline: "Plumber",
      field: "Plumbing",
      category: "artisans",
      rateLabel: "Ksh 100+",
      years: 3,
      availability: "part-time",
      skills: ["pipes", "fixtures"],
      photoUrl: "/media/photos/p1",
    });
  });

  it("handles multiple results from Supabase FTS", async () => {
    mocks.search.mockResolvedValue([
      makeRow({ id: "p1", name: "Alice" }),
      makeRow({ id: "p2", name: "Bob" }),
      makeRow({ id: "p3", name: "Charlie" }),
    ]);

    const results = await searchTalent({ q: "engineer" });

    expect(results).toHaveLength(3);
    expect(results.map((r) => r.name)).toEqual(["Alice", "Bob", "Charlie"]);
  });

  it("passes null for unset filters", async () => {
    mocks.search.mockResolvedValue([]);

    await searchTalent({});

    const call = mocks.search.mock.calls[0];
    expect(call[0].query).toBeNull();
    expect(call[0].countyId).toBeNull();
    expect(call[0].field).toBeNull();
    expect(call[0].qualification).toBeNull();
    expect(call[0].availability).toBeNull();
  });
});
