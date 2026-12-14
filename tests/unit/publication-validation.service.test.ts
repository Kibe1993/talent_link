import { vi, describe, it, expect, beforeEach, afterEach } from "vitest";

const mocks = vi.hoisted(() => ({
  candidateFindById: vi.fn(),
  listVideos: vi.fn(),
}));

vi.mock("@/lib/server/repositories/candidate-profiles.repository", () => ({
  candidateProfilesRepository: { findById: mocks.candidateFindById, listVideos: mocks.listVideos },
}));

import { publicationValidationService } from "@/lib/server/services/publication-validation.service";
import { ErrNotFound } from "@/lib/server/errors";

const PROFILE_ID = "profile-uuid-1";

function completeProfile() {
  return {
    id: PROFILE_ID,
    user_id: "user-1",
    name: "Jane Doe",
    headline: "Senior React Developer",
    bio: "Experienced frontend engineer with 8 years building accessible web applications.",
    phone: "+254712345678",
    skills: ["React", "TypeScript"],
  };
}

describe("publicationValidationService.validate", () => {
  afterEach(() => vi.clearAllMocks());

  it("returns video_required when the profile has zero videos", async () => {
    mocks.candidateFindById.mockResolvedValue(completeProfile());
    mocks.listVideos.mockResolvedValue([]);

    const result = await publicationValidationService.validate(PROFILE_ID);

    expect(result).toEqual({ ok: false, code: "video_required" });
  });

  it("returns field_required with missing field names when compulsory fields are empty", async () => {
    mocks.candidateFindById.mockResolvedValue({
      ...completeProfile(),
      headline: "",
      bio: "short",
    });
    mocks.listVideos.mockResolvedValue([{ id: "v1" }]);

    const result = await publicationValidationService.validate(PROFILE_ID);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("field_required");
      expect(result.missing).toContain("headline");
      expect(result.missing).toContain("bio");
    }
  });

  it("returns ok:true when the profile has videos and all compulsory fields", async () => {
    mocks.candidateFindById.mockResolvedValue(completeProfile());
    mocks.listVideos.mockResolvedValue([{ id: "v1" }, { id: "v2" }]);

    const result = await publicationValidationService.validate(PROFILE_ID);

    expect(result).toEqual({ ok: true });
  });

  it("throws ErrNotFound when the profile does not exist", async () => {
    mocks.candidateFindById.mockResolvedValue(null);

    await expect(publicationValidationService.validate(PROFILE_ID)).rejects.toBe(ErrNotFound);
  });

  it("flags skills as missing when the array is empty", async () => {
    mocks.candidateFindById.mockResolvedValue({ ...completeProfile(), skills: [] });
    mocks.listVideos.mockResolvedValue([{ id: "v1" }]);

    const result = await publicationValidationService.validate(PROFILE_ID);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("field_required");
      expect(result.missing).toContain("skills");
    }
  });

  it("flags phone as missing when it has fewer than 9 digits", async () => {
    mocks.candidateFindById.mockResolvedValue({ ...completeProfile(), phone: "123" });
    mocks.listVideos.mockResolvedValue([{ id: "v1" }]);

    const result = await publicationValidationService.validate(PROFILE_ID);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.missing).toContain("phone");
    }
  });
});