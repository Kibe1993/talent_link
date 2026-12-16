import { vi, describe, it, expect, beforeEach, afterEach } from "vitest";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  currentUser: vi.fn(),
  getPool: vi.fn(),
  withTransaction: vi.fn(),
  validateDatabaseUrl: vi.fn(),
  pingDatabase: vi.fn(),
  uploadVideoAsset: vi.fn(),
  resolveAssetUrl: vi.fn(),
  deleteCloudinaryAsset: vi.fn(),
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
  __resetPool: vi.fn(),
}));

vi.mock("@/lib/server/cloudinary/cloudinary-upload", () => ({
  uploadVideoAsset: mocks.uploadVideoAsset,
  uploadImage: vi.fn(),
  deleteCloudinaryAsset: mocks.deleteCloudinaryAsset,
}));

vi.mock("@/lib/server/media/asset-resolver", () => ({
  resolveAssetUrl: mocks.resolveAssetUrl,
  resolvePhotoUrl: vi.fn(),
  resolveLogoUrl: vi.fn(),
}));

import { candidateVideosService, validateVideo, VIDEO_MAX_BYTES, ALLOWED_MIME_TYPES } from "@/lib/server/services/candidate-videos.service";
import { createFakePool, type FakePool } from "@/tests/helpers/mock-pool";
import {
  candidatePrincipal,
  employerPrincipal,
  clerkSession,
  clerkUser,
  seedPrincipalQueries,
  type PrincipalSeed,
} from "@/tests/helpers/principals";

const CANDIDATE_PROFILE_ID = "00000000-0000-1000-8000-0000000000c1";
const CANDIDATE_USER_ID = "00000000-0000-0000-0000-000000000002";
const VIDEO_ID = "00000000-0000-1000-8000-0000000000v1";
const STORAGE_KEY = "c1/video/abc.mp4";

const MP4_BYTES = Buffer.alloc(12);
Buffer.from("ftyp").copy(MP4_BYTES, 4);
const WEBM_BYTES = Buffer.from([0x1a, 0x45, 0xdf, 0xa3]);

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
  mocks.withTransaction.mockImplementation(
    async (cb: (tx: { query: FakePool["query"] }) => Promise<unknown>) => cb({ query: pool.query }),
  );
  if (seed) {
    seedPrincipalQueries(pool, seed);
  }
}

function seedCandidateProfile(pool: FakePool, userId: string = CANDIDATE_USER_ID): void {
  pool.when("FROM candidate_profiles WHERE id = $1", () => [
    { id: CANDIDATE_PROFILE_ID, user_id: userId, name: "Jane", profile_status: "published", visibility: "visible" },
  ]);
}

function seedEmployerProfile(pool: FakePool): void {
  pool.when("FROM employer_profiles WHERE user_id", () => [
    { id: "emp-1", user_id: "emp-user-1", organization: "Acme", account_status: "active" },
  ]);
}

function seedEntitlement(pool: FakePool): void {
  pool.when(/FROM entitlements\s+WHERE employer_id/, () => [
    { id: "ent-1", employer_id: "emp-1", status: "active", expires_at: new Date(Date.now() + 86400000) },
  ]);
}

function makeVideo(overrides: Partial<{
  id: string;
  candidate_profile_id: string;
  kind: string;
  storage_key: string;
  language: string;
  duration_seconds: number | null;
  size_bytes: number;
  cloudinary_public_id: string;
}> = {}) {
  return {
    id: VIDEO_ID,
    candidate_profile_id: CANDIDATE_PROFILE_ID,
    kind: "general",
    storage_key: STORAGE_KEY,
    language: "english",
    duration_seconds: 60,
    size_bytes: 5_000_000,
    created_at: new Date(),
    updated_at: new Date(),
    ...overrides,
  };
}

describe("validateVideo", () => {
  it("accepts video/mp4 with .mp4 extension under size limit", () => {
    expect(() => validateVideo("video/mp4", "intro.mp4", 1000, "general", MP4_BYTES)).not.toThrow();
  });

  it("accepts video/webm with .webm extension under size limit", () => {
    expect(() => validateVideo("video/webm", "intro.webm", 1000, "general", WEBM_BYTES)).not.toThrow();
  });

  it("rejects unsupported MIME type", () => {
    expect(() => validateVideo("video/avi", "intro.avi", 1000, "general", MP4_BYTES)).toThrow();
  });

  it("rejects unsupported extension even with valid MIME", () => {
    expect(() => validateVideo("video/mp4", "intro.mov", 1000, "general", MP4_BYTES)).toThrow();
  });

  it("rejects invalid magic bytes", () => {
    expect(() => validateVideo("video/mp4", "intro.mp4", 1000, "general", Buffer.from([0, 0, 0, 0]))).toThrow();
  });

  it("rejects video over size limit", () => {
    expect(() => validateVideo("video/mp4", "intro.mp4", VIDEO_MAX_BYTES + 1, "general", MP4_BYTES)).toThrow();
  });

  it("accepts video up to size limit", () => {
    expect(() => validateVideo("video/mp4", "intro.mp4", VIDEO_MAX_BYTES, "general", MP4_BYTES)).not.toThrow();
  });

  it("rejects empty video", () => {
    expect(() => validateVideo("video/mp4", "intro.mp4", 0, "general", MP4_BYTES)).toThrow();
  });

  it("exports ALLOWED_MIME_TYPES with video/mp4 and video/webm", () => {
    expect(ALLOWED_MIME_TYPES.has("video/mp4")).toBe(true);
    expect(ALLOWED_MIME_TYPES.has("video/webm")).toBe(true);
  });
});

describe("candidateVideosService — contract", () => {
  let pool: FakePool;

  beforeEach(() => {
    pool = createFakePool();
    mocks.uploadVideoAsset.mockResolvedValue({ publicId: "cloudinary-pid", cdnUrl: "https://res.cloudinary.com/video.mp4" });
    mocks.resolveAssetUrl.mockResolvedValue("https://signed.example.com/video");
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe("uploadVideo", () => {
    it("uploads video to Storage and creates DB record", async () => {
      const seed = candidatePrincipal();
      setupAuth(seed);
      setupPool(pool, seed);
      seedCandidateProfile(pool);
      pool.when("INSERT INTO candidate_videos", () => [makeVideo()]);

      const video = await candidateVideosService.uploadVideo({
        candidateUserId: CANDIDATE_USER_ID,
        candidateProfileId: CANDIDATE_PROFILE_ID,
        bytes: (() => { const b = Buffer.alloc(5_000_000); Buffer.from("ftyp").copy(b, 4); return b; })(),
        mimeType: "video/mp4",
        filename: "intro.mp4",
        kind: "general",
        language: "english",
        durationSeconds: 60,
      });

      expect(video.id).toBe(VIDEO_ID);
      expect(mocks.uploadVideoAsset).toHaveBeenCalledWith(expect.objectContaining({
        mimeType: "video/mp4",
        folder: `hr-assistant/videos/${CANDIDATE_PROFILE_ID}`,
      }));
    });

    it("throws not_found when candidate profile missing", async () => {
      const seed = candidatePrincipal();
      setupAuth(seed);
      setupPool(pool, seed);
      pool.when("FROM candidate_profiles WHERE id = $1", () => []);

      await expect(
        candidateVideosService.uploadVideo({
          candidateUserId: CANDIDATE_USER_ID,
          candidateProfileId: CANDIDATE_PROFILE_ID,
          bytes: Buffer.alloc(100),
          mimeType: "video/mp4",
          filename: "intro.mp4",
          kind: "general",
          language: "english",
          durationSeconds: null,
        }),
      ).rejects.toMatchObject({ code: "not_found" });
    });

    it("throws forbidden when requester does not own the profile", async () => {
      const seed = candidatePrincipal();
      setupAuth(seed);
      setupPool(pool, seed);
      seedCandidateProfile(pool, "different-user-id");

      await expect(
        candidateVideosService.uploadVideo({
          candidateUserId: CANDIDATE_USER_ID,
          candidateProfileId: CANDIDATE_PROFILE_ID,
          bytes: Buffer.alloc(100),
          mimeType: "video/mp4",
          filename: "intro.mp4",
          kind: "general",
          language: "english",
          durationSeconds: null,
        }),
      ).rejects.toMatchObject({ code: "forbidden" });
    });

    it("throws on unsupported video format", async () => {
      const seed = candidatePrincipal();
      setupAuth(seed);
      setupPool(pool, seed);
      seedCandidateProfile(pool);

      await expect(
        candidateVideosService.uploadVideo({
          candidateUserId: CANDIDATE_USER_ID,
          candidateProfileId: CANDIDATE_PROFILE_ID,
          bytes: Buffer.alloc(100),
          mimeType: "video/avi",
          filename: "intro.avi",
          kind: "general",
          language: "english",
          durationSeconds: null,
        }),
      ).rejects.toMatchObject({ code: "unsupported_video_format" });
    });

    it("throws on video over 50MB", async () => {
      const seed = candidatePrincipal();
      setupAuth(seed);
      setupPool(pool, seed);
      seedCandidateProfile(pool);

      await expect(
        candidateVideosService.uploadVideo({
          candidateUserId: CANDIDATE_USER_ID,
          candidateProfileId: CANDIDATE_PROFILE_ID,
          bytes: (() => { const b = Buffer.alloc(VIDEO_MAX_BYTES + 1); Buffer.from("ftyp").copy(b, 4); return b; })(),
          mimeType: "video/mp4",
          filename: "intro.mp4",
          kind: "general",
          language: "english",
          durationSeconds: null,
        }),
      ).rejects.toMatchObject({ code: "video_too_large" });
    });
  });

  describe("listVideos", () => {
    it("returns videos for candidate owner", async () => {
      const seed = candidatePrincipal();
      setupAuth(seed);
      setupPool(pool, seed);
      seedCandidateProfile(pool);
      const videos = [makeVideo()];
      pool.when("FROM candidate_videos WHERE candidate_profile_id", () => videos);

      const result = await candidateVideosService.listVideos(CANDIDATE_USER_ID, CANDIDATE_PROFILE_ID);
      expect(result).toEqual(videos);
    });

    it("returns videos for employer with entitlement", async () => {
      const seed = employerPrincipal();
      setupAuth(seed);
      setupPool(pool, seed);
      seedCandidateProfile(pool);
      seedEmployerProfile(pool);
      seedEntitlement(pool);
      pool.when("FROM candidate_videos WHERE candidate_profile_id", () => [makeVideo()]);

      const result = await candidateVideosService.listVideos(seed.clerkUserId, CANDIDATE_PROFILE_ID);
      expect(result).toHaveLength(1);
    });

    it("throws forbidden for employer without entitlement", async () => {
      const seed = employerPrincipal();
      setupAuth(seed);
      setupPool(pool, seed);
      seedCandidateProfile(pool);
      seedEmployerProfile(pool);
      pool.when("FROM entitlements WHERE employer_id", () => []);

      await expect(
        candidateVideosService.listVideos(seed.clerkUserId, CANDIDATE_PROFILE_ID),
      ).rejects.toMatchObject({ code: "forbidden" });
    });

    it("throws not_found when candidate profile missing", async () => {
      const seed = candidatePrincipal();
      setupAuth(seed);
      setupPool(pool, seed);
      pool.when("FROM candidate_profiles WHERE id = $1", () => []);

      await expect(
        candidateVideosService.listVideos(CANDIDATE_USER_ID, CANDIDATE_PROFILE_ID),
      ).rejects.toMatchObject({ code: "not_found" });
    });
  });

  describe("getSignedVideoUrl", () => {
    it("returns signed URL for candidate owner", async () => {
      const seed = candidatePrincipal();
      setupAuth(seed);
      setupPool(pool, seed);
      seedCandidateProfile(pool);
      pool.when("FROM candidate_videos WHERE candidate_profile_id", () => [makeVideo()]);

      const result = await candidateVideosService.getSignedVideoUrl(
        CANDIDATE_USER_ID,
        CANDIDATE_PROFILE_ID,
        VIDEO_ID,
      );

      expect(result.url).toBe("https://signed.example.com/video");
      expect(result.video.id).toBe(VIDEO_ID);
      expect(mocks.resolveAssetUrl).toHaveBeenCalledWith(expect.objectContaining({
        bucket: "videos",
        expiresInSeconds: 3600,
      }));
    });

    it("returns signed URL for employer with entitlement", async () => {
      const seed = employerPrincipal();
      setupAuth(seed);
      setupPool(pool, seed);
      seedCandidateProfile(pool);
      seedEmployerProfile(pool);
      seedEntitlement(pool);
      pool.when("FROM candidate_videos WHERE candidate_profile_id", () => [makeVideo()]);

      const result = await candidateVideosService.getSignedVideoUrl(
        seed.clerkUserId,
        CANDIDATE_PROFILE_ID,
        VIDEO_ID,
      );

      expect(result.url).toBe("https://signed.example.com/video");
    });

    it("throws not_found when video not found", async () => {
      const seed = candidatePrincipal();
      setupAuth(seed);
      setupPool(pool, seed);
      seedCandidateProfile(pool);
      pool.when("FROM candidate_videos WHERE candidate_profile_id", () => []);

      await expect(
        candidateVideosService.getSignedVideoUrl(CANDIDATE_USER_ID, CANDIDATE_PROFILE_ID, "missing"),
      ).rejects.toMatchObject({ code: "not_found" });
    });

    it("throws forbidden for employer without entitlement", async () => {
      const seed = employerPrincipal();
      setupAuth(seed);
      setupPool(pool, seed);
      seedCandidateProfile(pool);
      seedEmployerProfile(pool);
      pool.when("FROM entitlements WHERE employer_id", () => []);

      await expect(
        candidateVideosService.getSignedVideoUrl(seed.clerkUserId, CANDIDATE_PROFILE_ID, VIDEO_ID),
      ).rejects.toMatchObject({ code: "forbidden" });
    });
  });

  describe("uploadVideo — kind/language guards", () => {
    it("rejects kind='introduction' with unsupported_video_kind", async () => {
      const seed = candidatePrincipal();
      setupAuth(seed);
      setupPool(pool, seed);
      seedCandidateProfile(pool);

      await expect(
        candidateVideosService.uploadVideo({
          candidateUserId: CANDIDATE_USER_ID,
          candidateProfileId: CANDIDATE_PROFILE_ID,
          bytes: Buffer.alloc(100),
          mimeType: "video/mp4",
          filename: "intro.mp4",
          kind: "introduction" as "general",
          language: "english",
          durationSeconds: null,
        }),
      ).rejects.toMatchObject({ code: "unsupported_video_kind" });
    });

    it("rejects language='en' with unsupported_video_language", async () => {
      const seed = candidatePrincipal();
      setupAuth(seed);
      setupPool(pool, seed);
      seedCandidateProfile(pool);

      await expect(
        candidateVideosService.uploadVideo({
          candidateUserId: CANDIDATE_USER_ID,
          candidateProfileId: CANDIDATE_PROFILE_ID,
          bytes: Buffer.alloc(100),
          mimeType: "video/mp4",
          filename: "intro.mp4",
          kind: "general",
          language: "en" as "english",
          durationSeconds: null,
        }),
      ).rejects.toMatchObject({ code: "unsupported_video_language" });
    });
  });

  describe("deleteVideo", () => {
    it("throws forbidden when the profile belongs to another user", async () => {
      const seed = candidatePrincipal();
      setupAuth(seed);
      setupPool(pool, seed);
      seedCandidateProfile(pool, "different-user-id");

      await expect(
        candidateVideosService.deleteVideo({
          candidateUserId: CANDIDATE_USER_ID,
          candidateProfileId: CANDIDATE_PROFILE_ID,
          videoId: VIDEO_ID,
        }),
      ).rejects.toMatchObject({ code: "forbidden" });
    });

    it("throws not_found when the profile does not exist", async () => {
      const seed = candidatePrincipal();
      setupAuth(seed);
      setupPool(pool, seed);
      pool.when("FROM candidate_profiles WHERE id = $1", () => []);

      await expect(
        candidateVideosService.deleteVideo({
          candidateUserId: CANDIDATE_USER_ID,
          candidateProfileId: CANDIDATE_PROFILE_ID,
          videoId: VIDEO_ID,
        }),
      ).rejects.toMatchObject({ code: "not_found" });
    });

    it("throws not_found when the video does not exist", async () => {
      const seed = candidatePrincipal();
      setupAuth(seed);
      setupPool(pool, seed);
      seedCandidateProfile(pool);
      pool.when("FROM candidate_videos WHERE candidate_profile_id", () => []);

      await expect(
        candidateVideosService.deleteVideo({
          candidateUserId: CANDIDATE_USER_ID,
          candidateProfileId: CANDIDATE_PROFILE_ID,
          videoId: VIDEO_ID,
        }),
      ).rejects.toMatchObject({ code: "not_found" });
    });

    it("destroys the Cloudinary asset and deletes the DB row on success", async () => {
      const seed = candidatePrincipal();
      setupAuth(seed);
      setupPool(pool, seed);
      seedCandidateProfile(pool);
      const video = makeVideo({ cloudinary_public_id: "cloud-pid-1" });
      pool.when("FROM candidate_videos WHERE candidate_profile_id", () => [video]);
      pool.when("DELETE FROM candidate_videos WHERE id = $1", () => []);
      mocks.deleteCloudinaryAsset.mockResolvedValue(undefined);

      await candidateVideosService.deleteVideo({
        candidateUserId: CANDIDATE_USER_ID,
        candidateProfileId: CANDIDATE_PROFILE_ID,
        videoId: VIDEO_ID,
      });

      expect(mocks.deleteCloudinaryAsset).toHaveBeenCalledWith("cloud-pid-1", "video");
    });

    it("proceeds with DB delete even when Cloudinary delete fails", async () => {
      const seed = candidatePrincipal();
      setupAuth(seed);
      setupPool(pool, seed);
      seedCandidateProfile(pool);
      const video = makeVideo({ cloudinary_public_id: "cloud-pid-2" });
      pool.when("FROM candidate_videos WHERE candidate_profile_id", () => [video]);
      pool.when("DELETE FROM candidate_videos WHERE id = $1", () => []);
      mocks.deleteCloudinaryAsset.mockRejectedValue(new Error("cloudinary down"));

      await candidateVideosService.deleteVideo({
        candidateUserId: CANDIDATE_USER_ID,
        candidateProfileId: CANDIDATE_PROFILE_ID,
        videoId: VIDEO_ID,
      });

      expect(mocks.deleteCloudinaryAsset).toHaveBeenCalled();
    });
  });
});