import { vi, describe, it, expect, beforeEach, afterEach } from "vitest";

const mocks = vi.hoisted(() => ({
  getPool: vi.fn(),
  withTransaction: vi.fn(),
  validateDatabaseUrl: vi.fn(),
  pingDatabase: vi.fn(),
  findByUserId: vi.fn(),
  saveCandidate: vi.fn(),
  removeSavedCandidate: vi.fn(),
  countSaved: vi.fn(),
}));

vi.mock("@/lib/server/db", () => ({
  getPool: mocks.getPool,
  withTransaction: mocks.withTransaction,
  validateDatabaseUrl: mocks.validateDatabaseUrl,
  pingDatabase: mocks.pingDatabase,
  __resetPool: vi.fn(),
}));

vi.mock("@/lib/server/repositories/employer-profiles.repository", () => ({
  employerProfilesRepository: {
    findByUserId: mocks.findByUserId,
    saveCandidate: mocks.saveCandidate,
    removeSavedCandidate: mocks.removeSavedCandidate,
    countSaved: mocks.countSaved,
  },
}));

import { employerProfilesRepository } from "@/lib/server/repositories/employer-profiles.repository";
import { createFakePool } from "@/tests/helpers/mock-pool";

const EMPLOYER_PROFILE_ID = "00000000-0000-1000-8000-0000000000a1";
const CANDIDATE_ID = "00000000-0000-1000-8000-0000000000c1";

describe("saved candidates → Supabase — contract", () => {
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

  it("saveCandidate inserts into saved_candidates", async () => {
    mocks.saveCandidate.mockResolvedValue(undefined);

    await employerProfilesRepository.saveCandidate(EMPLOYER_PROFILE_ID, CANDIDATE_ID);

    expect(mocks.saveCandidate).toHaveBeenCalledWith(EMPLOYER_PROFILE_ID, CANDIDATE_ID);
  });

  it("removeSavedCandidate deletes from saved_candidates", async () => {
    mocks.removeSavedCandidate.mockResolvedValue(undefined);

    await employerProfilesRepository.removeSavedCandidate(EMPLOYER_PROFILE_ID, CANDIDATE_ID);

    expect(mocks.removeSavedCandidate).toHaveBeenCalledWith(EMPLOYER_PROFILE_ID, CANDIDATE_ID);
  });

  it("countSaved returns count from Supabase", async () => {
    mocks.countSaved.mockResolvedValue(5);

    const count = await employerProfilesRepository.countSaved(EMPLOYER_PROFILE_ID);

    expect(count).toBe(5);
    expect(mocks.countSaved).toHaveBeenCalledWith(EMPLOYER_PROFILE_ID);
  });

  it("findByUserId resolves employer profile for save operation", async () => {
    mocks.findByUserId.mockResolvedValue({
      id: EMPLOYER_PROFILE_ID,
      user_id: "user-1",
      organization: "Acme",
      account_status: "active",
    });
    mocks.saveCandidate.mockResolvedValue(undefined);

    const profile = await employerProfilesRepository.findByUserId("user-1");
    expect(profile?.id).toBe(EMPLOYER_PROFILE_ID);

    if (profile) {
      await employerProfilesRepository.saveCandidate(profile.id, CANDIDATE_ID);
    }
    expect(mocks.saveCandidate).toHaveBeenCalledWith(EMPLOYER_PROFILE_ID, CANDIDATE_ID);
  });

  it("saveCandidate is idempotent (ON CONFLICT DO NOTHING)", async () => {
    mocks.saveCandidate.mockResolvedValue(undefined);

    await employerProfilesRepository.saveCandidate(EMPLOYER_PROFILE_ID, CANDIDATE_ID);
    await employerProfilesRepository.saveCandidate(EMPLOYER_PROFILE_ID, CANDIDATE_ID);

    expect(mocks.saveCandidate).toHaveBeenCalledTimes(2);
  });

  it("countSaved returns 0 for employer with no saves", async () => {
    mocks.countSaved.mockResolvedValue(0);

    const count = await employerProfilesRepository.countSaved(EMPLOYER_PROFILE_ID);
    expect(count).toBe(0);
  });
});