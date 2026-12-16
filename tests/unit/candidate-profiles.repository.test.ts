import { vi, describe, it, expect, beforeEach, afterEach } from "vitest";

const mocks = vi.hoisted(() => ({
  poolQuery: vi.fn(),
}));

vi.mock("@/lib/server/db", () => ({
  getPool: async () => ({ query: mocks.poolQuery }),
}));

import { candidateProfilesRepository } from "@/lib/server/repositories/candidate-profiles.repository";

const PROFILE_ID = "profile-uuid-1";

function makeResumeRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "doc-uuid-1",
    candidate_profile_id: PROFILE_ID,
    kind: "resume",
    storage_key: "resumes/key.pdf",
    original_filename: "resume.pdf",
    mime_type: "application/pdf",
    size_bytes: 1024,
    acl: "private",
    cloudinary_public_id: null,
    cloudinary_url: "https://res.cloudinary.com/x/resume.pdf",
    created_at: new Date(),
    ...overrides,
  };
}

function makeProfileRow(overrides: Record<string, unknown> = {}) {
  return {
    id: PROFILE_ID,
    user_id: "user-uuid-1",
    name: "Jane Doe",
    headline: "Dev",
    bio: "",
    phone: "+254700000000",
    skills: [],
    years: 0,
    field: null,
    qualification: null,
    availability: null,
    rate_label: null,
    county_id: null,
    industry_id: null,
    occupation_id: null,
    details: null,
    created_at: new Date(),
    updated_at: new Date(),
    last_updated_at: new Date(),
    ...overrides,
  };
}

describe("candidateProfilesRepository.findPrimaryResume", () => {
  beforeEach(() => mocks.poolQuery.mockReset());
  afterEach(() => vi.clearAllMocks());

  it("returns the latest resume document ordered by created_at DESC", async () => {
    const resume = makeResumeRow();
    mocks.poolQuery.mockResolvedValue([resume]);

    const result = await candidateProfilesRepository.findPrimaryResume(PROFILE_ID);
    expect(result).toEqual(resume);
    const [sql, params] = mocks.poolQuery.mock.calls[0];
    expect(sql).toContain("kind = 'resume'");
    expect(sql).toContain("ORDER BY created_at DESC");
    expect(sql).toContain("LIMIT 1");
    expect(params).toEqual([PROFILE_ID]);
  });

  it("returns null when no resume document exists", async () => {
    mocks.poolQuery.mockResolvedValue([]);
    const result = await candidateProfilesRepository.findPrimaryResume(PROFILE_ID);
    expect(result).toBeNull();
  });

  it("does not return non-resume documents (filtered by kind='resume')", async () => {
    mocks.poolQuery.mockResolvedValue([]);
    await candidateProfilesRepository.findPrimaryResume(PROFILE_ID);
    const [sql] = mocks.poolQuery.mock.calls[0];
    expect(sql).toContain("kind = 'resume'");
  });
});

describe("candidateProfilesRepository.updateDetails", () => {
  beforeEach(() => mocks.poolQuery.mockReset());
  afterEach(() => vi.clearAllMocks());

  it("updates only the provided field and preserves others (partial update)", async () => {
    const updated = makeProfileRow({ name: "New Name" });
    mocks.poolQuery.mockResolvedValue([updated]);

    const result = await candidateProfilesRepository.updateDetails(PROFILE_ID, { name: "New Name" });
    expect(result).toEqual(updated);
    const [sql, params] = mocks.poolQuery.mock.calls[0];
    expect(sql).toContain("name = $1");
    expect(sql).not.toContain("headline =");
    expect(params[0]).toBe("New Name");
    expect(params[params.length - 1]).toBe(PROFILE_ID);
  });

  it("updates multiple fields when several are provided", async () => {
    mocks.poolQuery.mockResolvedValue([makeProfileRow({ name: "X", headline: "Y" })]);

    await candidateProfilesRepository.updateDetails(PROFILE_ID, { name: "X", headline: "Y" });
    const [sql, params] = mocks.poolQuery.mock.calls[0];
    expect(sql).toContain("name = $1");
    expect(sql).toContain("headline = $2");
    expect(params[0]).toBe("X");
    expect(params[1]).toBe("Y");
  });

  it("refreshes last_updated_at to now()", async () => {
    mocks.poolQuery.mockResolvedValue([makeProfileRow()]);

    await candidateProfilesRepository.updateDetails(PROFILE_ID, { name: "Z" });
    const [sql] = mocks.poolQuery.mock.calls[0];
    expect(sql).toContain("last_updated_at = now()");
  });

  it("serializes details to JSONB via the parameter value (driver handles JSON)", async () => {
    mocks.poolQuery.mockResolvedValue([makeProfileRow()]);

    const details = { experience: [{ company: "Acme" }] };
    await candidateProfilesRepository.updateDetails(PROFILE_ID, { details });
    const [sql, params] = mocks.poolQuery.mock.calls[0];
    expect(sql).toContain("details = $");
    expect(params).toContain(details);
  });

  it("uses parameterized query values (no string concatenation of values)", async () => {
    mocks.poolQuery.mockResolvedValue([makeProfileRow()]);

    await candidateProfilesRepository.updateDetails(PROFILE_ID, { name: "Jane'; DROP TABLE--" });
    const [sql, params] = mocks.poolQuery.mock.calls[0];
    expect(sql).not.toContain("Jane'; DROP TABLE--");
    expect(params).toContain("Jane'; DROP TABLE--");
  });
});
describe("candidateProfilesRepository.findByUserId", () => {
  beforeEach(() => mocks.poolQuery.mockReset());
  afterEach(() => vi.clearAllMocks());

  it("includes photo_cloudinary_url subquery in SQL", async () => {
    mocks.poolQuery.mockResolvedValue([makeProfileRow({ photo_cloudinary_url: "https://cdn/photo.jpg" })]);

    const result = await candidateProfilesRepository.findByUserId("user-uuid-1");
    expect(result?.photo_cloudinary_url).toBe("https://cdn/photo.jpg");
    const [sql, params] = mocks.poolQuery.mock.calls[0];
    expect(sql).toContain("photo_cloudinary_url");
    expect(sql).toContain("candidate_documents");
    expect(sql).toContain("kind = 'photo'");
    expect(params).toEqual(["user-uuid-1"]);
  });

  it("returns null when no profile exists", async () => {
    mocks.poolQuery.mockResolvedValue([]);
    const result = await candidateProfilesRepository.findByUserId("missing");
    expect(result).toBeNull();
  });
});

describe("candidateProfilesRepository.findById", () => {
  beforeEach(() => mocks.poolQuery.mockReset());
  afterEach(() => vi.clearAllMocks());

  it("includes photo_cloudinary_url subquery in SQL", async () => {
    mocks.poolQuery.mockResolvedValue([makeProfileRow({ photo_cloudinary_url: "https://cdn/photo.jpg" })]);

    const result = await candidateProfilesRepository.findById(PROFILE_ID);
    expect(result?.photo_cloudinary_url).toBe("https://cdn/photo.jpg");
    const [sql, params] = mocks.poolQuery.mock.calls[0];
    expect(sql).toContain("photo_cloudinary_url");
    expect(sql).toContain("candidate_documents");
    expect(sql).toContain("kind = 'photo'");
    expect(params).toEqual([PROFILE_ID]);
  });

  it("returns null when no profile exists", async () => {
    mocks.poolQuery.mockResolvedValue([]);
    const result = await candidateProfilesRepository.findById("missing");
    expect(result).toBeNull();
  });
});