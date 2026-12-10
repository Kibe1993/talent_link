import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { createMockStorage, type MockStorage } from "@/tests/fixtures/storage";
import {
  buildStorageKey,
  isPublicBucket,
  aclForBucket,
  type BucketName,
} from "@/lib/server/storage";

describe("storage module — unit", () => {
  let mock: MockStorage;

  beforeEach(() => {
    mock = createMockStorage();
  });

  afterEach(() => {
    mock.reset();
  });

  describe("uploadFile (via mock)", () => {
    it("uploads to the correct bucket", async () => {
      const key = buildStorageKey("profile-1", "resumes", "pdf");
      const bytes = Buffer.from("test resume content");

      const result = await mock.upload("resumes", key, bytes, "application/pdf");

      expect(result.storageKey).toBe(key);
      expect(mock.has("resumes", key)).toBe(true);
    });

    it("upsert:false — fails on key collision", async () => {
      const key = buildStorageKey("profile-1", "resumes", "pdf");
      const bytes = Buffer.from("content");

      await mock.upload("resumes", key, bytes, "application/pdf");

      await expect(mock.upload("resumes", key, bytes, "application/pdf"))
        .rejects.toThrow("Key already exists");
    });

    it("candidate-photos bucket accepts photos", async () => {
      const key = buildStorageKey("profile-1", "candidate-photos", "jpg");
      const bytes = Buffer.from("fake jpeg");

      await mock.upload("candidate-photos", key, bytes, "image/jpeg");
      expect(mock.has("candidate-photos", key)).toBe(true);
    });
  });

  describe("createSignedUrl (via mock)", () => {
    it("returns a time-limited URL for private buckets", async () => {
      const key = buildStorageKey("profile-1", "resumes", "pdf");
      await mock.upload("resumes", key, Buffer.from("content"), "application/pdf");

      const url = await mock.createSignedUrl("resumes", key, 3600);

      expect(url).toContain("https://mock-supabase.storage/resumes/");
      expect(url).toContain("token=signed-");
    });

    it("throws for non-existent key", async () => {
      await expect(mock.createSignedUrl("resumes", "nonexistent", 3600))
        .rejects.toThrow("Key not found");
    });
  });

  describe("deleteFile (via mock)", () => {
    it("deletes a file from the bucket", async () => {
      const key = buildStorageKey("profile-1", "resumes", "pdf");
      await mock.upload("resumes", key, Buffer.from("content"), "application/pdf");
      expect(mock.has("resumes", key)).toBe(true);

      await mock.delete("resumes", key);
      expect(mock.has("resumes", key)).toBe(false);
    });
  });

  describe("buildStorageKey", () => {
    it("generates key with profileId/kind/uuid.ext structure", () => {
      const key = buildStorageKey("profile-1", "resumes", "pdf");
      expect(key).toMatch(/^profile-1\/resumes\/[0-9a-f-]+\.pdf$/);
    });

    it("generates unique keys", () => {
      const key1 = buildStorageKey("profile-1", "resumes", "pdf");
      const key2 = buildStorageKey("profile-1", "resumes", "pdf");
      expect(key1).not.toBe(key2);
    });
  });

  describe("bucket ACLs", () => {
    it("candidate-photos is public-read", () => {
      expect(isPublicBucket("candidate-photos")).toBe(true);
      expect(aclForBucket("candidate-photos")).toBe("public-read");
    });

    it("resumes is private", () => {
      expect(isPublicBucket("resumes")).toBe(false);
      expect(aclForBucket("resumes")).toBe("private");
    });

    it("certificates is private", () => {
      expect(aclForBucket("certificates")).toBe("private");
    });

    it("national-ids is admin-only", () => {
      expect(aclForBucket("national-ids")).toBe("admin-only");
    });

    it("videos is private", () => {
      expect(aclForBucket("videos")).toBe("private");
    });
  });
});