import { vi, describe, it, expect, beforeEach } from "vitest";

const mocks = vi.hoisted(() => ({
  uploadFile: vi.fn(),
  deleteFile: vi.fn(),
  findByUserId: vi.fn(),
  createDocument: vi.fn(),
}));

vi.mock("@/lib/server/storage", () => ({
  uploadFile: mocks.uploadFile,
  deleteFile: mocks.deleteFile,
  buildStorageKey: (profileId: string, kind: string, ext: string) => `${profileId}/${kind}/test-uuid.${ext}`,
  aclForBucket: (bucket: string) => {
    if (bucket === "candidate-photos") return "public-read" as const;
    if (bucket === "national-ids") return "admin-only" as const;
    return "private" as const;
  },
  isPublicBucket: (bucket: string) => bucket === "candidate-photos",
  getPublicUrl: (bucket: string, key: string) => `https://supabase.storage/${bucket}/${key}`,
  createSignedUrl: vi.fn(),
  __resetStorageClient: vi.fn(),
}));

vi.mock("@/lib/server/repositories/candidate-profiles.repository", () => ({
  candidateProfilesRepository: {
    findByUserId: mocks.findByUserId,
    createDocument: mocks.createDocument,
  },
}));

import { validateFile, uploadCandidateDocument } from "@/lib/server/uploads";

function pdfBuffer(size: number = 100): Buffer {
  const header = Buffer.from("%PDF-1.4\n");
  const body = Buffer.alloc(Math.max(0, size - header.length), 0x41);
  return Buffer.concat([header, body]);
}

function jpegBuffer(size: number = 100): Buffer {
  const header = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);
  const body = Buffer.alloc(Math.max(0, size - header.length), 0x41);
  return Buffer.concat([header, body]);
}

function pngBuffer(size: number = 100): Buffer {
  const header = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const body = Buffer.alloc(Math.max(0, size - header.length), 0x41);
  return Buffer.concat([header, body]);
}

function webpBuffer(size: number = 20): Buffer {
  const header = Buffer.from("RIFF\x00\x00\x00\x00WEBP");
  const body = Buffer.alloc(Math.max(0, size - header.length), 0x41);
  return Buffer.concat([header, body]);
}

function mp4Buffer(size: number = 20): Buffer {
  const buf = Buffer.alloc(Math.max(12, size), 0);
  buf.write("ftyp", 4, "ascii");
  return buf;
}

function webmBuffer(size: number = 20): Buffer {
  const header = Buffer.from([0x1a, 0x45, 0xdf, 0xa3]);
  const body = Buffer.alloc(Math.max(0, size - header.length), 0x41);
  return Buffer.concat([header, body]);
}

describe("validateFile — contract", () => {
  it("accepts valid PDF resume", () => {
    const result = validateFile("resume", pdfBuffer(), "application/pdf", "resume.pdf");
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.ext).toBe("pdf");
      expect(result.bucket).toBe("resumes");
      expect(result.acl).toBe("private");
    }
  });

  it("accepts valid JPEG photo", () => {
    const result = validateFile("photo", jpegBuffer(), "image/jpeg", "photo.jpg");
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.ext).toBe("jpg");
      expect(result.bucket).toBe("candidate-photos");
      expect(result.acl).toBe("public-read");
    }
  });

  it("accepts valid PNG photo", () => {
    const result = validateFile("photo", pngBuffer(), "image/png", "photo.png");
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.ext).toBe("png");
  });

  it("accepts valid WebP photo", () => {
    const result = validateFile("photo", webpBuffer(), "image/webp", "photo.webp");
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.ext).toBe("webp");
  });

  it("rejects .exe file by extension", () => {
    const result = validateFile("resume", Buffer.from("MZ\x90\x00"), "application/x-msdownload", "malware.exe");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe("invalid_type");
  });

  it("rejects oversize photo (10MB > 2MB limit)", () => {
    const huge = Buffer.alloc(10_000_000, 0x41);
    const result = validateFile("photo", huge, "image/jpeg", "big.jpg");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe("too_large");
  });

  it("rejects oversize resume (10MB > 5MB limit)", () => {
    const huge = Buffer.alloc(10_000_000, 0x41);
    const result = validateFile("resume", huge, "application/pdf", "big.pdf");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe("too_large");
  });

  it("rejects empty file", () => {
    const result = validateFile("resume", Buffer.alloc(0), "application/pdf", "empty.pdf");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe("empty");
  });

  it("rejects invalid MIME type for resume (JPEG bytes with application/pdf mime)", () => {
    const result = validateFile("resume", jpegBuffer(), "image/jpeg", "resume.jpg");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe("invalid_type");
  });

  it("rejects mismatched magic bytes (not PDF despite mime)", () => {
    const result = validateFile("resume", Buffer.from("NOTPDF"), "application/pdf", "fake.pdf");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe("invalid_type");
  });

  it("accepts valid PDF certificate", () => {
    const result = validateFile("certificate", pdfBuffer(), "application/pdf", "cert.pdf");
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.bucket).toBe("certificates");
      expect(result.acl).toBe("private");
    }
  });

  it("accepts valid JPEG certificate", () => {
    const result = validateFile("certificate", jpegBuffer(), "image/jpeg", "cert.jpg");
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.ext).toBe("jpg");
  });

  it("accepts valid JPEG national-id", () => {
    const result = validateFile("national-id", jpegBuffer(), "image/jpeg", "id.jpg");
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.bucket).toBe("national-ids");
      expect(result.acl).toBe("admin-only");
    }
  });

  it("accepts valid PNG national-id", () => {
    const result = validateFile("national-id", pngBuffer(), "image/png", "id.png");
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.bucket).toBe("national-ids");
  });

  it("accepts valid MP4 video", () => {
    const result = validateFile("video", mp4Buffer(), "video/mp4", "intro.mp4");
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.bucket).toBe("videos");
      expect(result.acl).toBe("private");
    }
  });

  it("accepts valid WebM video", () => {
    const result = validateFile("video", webmBuffer(), "video/webm", "intro.webm");
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.ext).toBe("webm");
  });

  it("rejects oversize video (over VIDEO_MAX_BYTES limit)", () => {
    const huge = Buffer.alloc(151_000_000, 0x41);
    Buffer.from("ftyp").copy(huge, 4);
    const result = validateFile("video", huge, "video/mp4", "big.mp4");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe("too_large");
  });

  it("rejects .svg by extension", () => {
    const result = validateFile("photo", Buffer.from("<svg>"), "image/svg+xml", "xss.svg");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe("invalid_type");
  });
});

describe("uploadCandidateDocument — contract", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("uploads file and creates document record", async () => {
    mocks.findByUserId.mockResolvedValue({ id: "profile-1", user_id: "user-1" });
    mocks.uploadFile.mockResolvedValue({ storageKey: "profile-1/resume/test.pdf" });
    mocks.createDocument.mockResolvedValue({ id: "doc-1", storage_key: "profile-1/resume/test.pdf" });

    const result = await uploadCandidateDocument("user-1", "resume", pdfBuffer(), "application/pdf", "resume.pdf");

    expect(result.documentId).toBe("doc-1");
    expect(mocks.uploadFile).toHaveBeenCalledTimes(1);
    expect(mocks.createDocument).toHaveBeenCalledTimes(1);

    const createCall = mocks.createDocument.mock.calls[0][0];
    expect(createCall.profileId).toBe("profile-1");
    expect(createCall.kind).toBe("resume");
    expect(createCall.acl).toBe("private");
  });

  it("rejects photo kind with invalid_upload_kind", async () => {
    await expect(uploadCandidateDocument("user-1", "photo", jpegBuffer(), "image/jpeg", "photo.jpg"))
      .rejects.toMatchObject({ code: "invalid_upload_kind" });
  });

  it("passes correct ACL for national-id (admin-only)", async () => {
    mocks.findByUserId.mockResolvedValue({ id: "profile-1", user_id: "user-1" });
    mocks.uploadFile.mockResolvedValue({ storageKey: "profile-1/national-id/test.jpg" });
    mocks.createDocument.mockResolvedValue({ id: "doc-3" });

    await uploadCandidateDocument("user-1", "national-id", jpegBuffer(), "image/jpeg", "id.jpg");

    const createCall = mocks.createDocument.mock.calls[0][0];
    expect(createCall.acl).toBe("admin-only");
  });

  it("throws on missing candidate profile", async () => {
    mocks.findByUserId.mockResolvedValue(null);

    await expect(uploadCandidateDocument("user-x", "resume", pdfBuffer(), "application/pdf", "resume.pdf"))
      .rejects.toMatchObject({ code: "candidate_profile_not_found" });
  });

  it("throws on invalid file type", async () => {
    await expect(uploadCandidateDocument("user-1", "resume", Buffer.from("MZ"), "application/x-msdownload", "mal.exe"))
      .rejects.toMatchObject({ code: "file_invalid_type" });
  });

  it("throws on oversize file", async () => {
    const huge = Buffer.alloc(10_000_000, 0x41);
    await expect(uploadCandidateDocument("user-1", "resume", huge, "application/pdf", "big.pdf"))
      .rejects.toMatchObject({ code: "file_too_large" });
  });

  it("cleans up storage on DB failure", async () => {
    mocks.findByUserId.mockResolvedValue({ id: "profile-1", user_id: "user-1" });
    mocks.uploadFile.mockResolvedValue({ storageKey: "profile-1/resume/test.pdf" });
    mocks.createDocument.mockRejectedValue(new Error("DB connection failed"));

    await expect(uploadCandidateDocument("user-1", "resume", pdfBuffer(), "application/pdf", "resume.pdf"))
      .rejects.toThrow("DB connection failed");

    expect(mocks.deleteFile).toHaveBeenCalledTimes(1);
  });

  it("does not delete file if upload itself fails", async () => {
    mocks.findByUserId.mockResolvedValue({ id: "profile-1", user_id: "user-1" });
    mocks.uploadFile.mockRejectedValue(new Error("Storage upload failed"));

    await expect(uploadCandidateDocument("user-1", "resume", pdfBuffer(), "application/pdf", "resume.pdf"))
      .rejects.toThrow("Storage upload failed");

    expect(mocks.deleteFile).not.toHaveBeenCalled();
  });

  it("candidate_documents record references correct candidate profile ID", async () => {
    mocks.findByUserId.mockResolvedValue({ id: "profile-42", user_id: "user-42" });
    mocks.uploadFile.mockResolvedValue({ storageKey: "profile-42/resume/test.pdf" });
    mocks.createDocument.mockResolvedValue({ id: "doc-42" });

    await uploadCandidateDocument("user-42", "resume", pdfBuffer(), "application/pdf", "resume.pdf");

    const createCall = mocks.createDocument.mock.calls[0][0];
    expect(createCall.profileId).toBe("profile-42");
  });

  it("uses profileId parameter directly when provided, skipping findByUserId lookup", async () => {
    mocks.uploadFile.mockResolvedValue({ storageKey: "profile-direct/resume/test.pdf" });
    mocks.createDocument.mockResolvedValue({ id: "doc-direct" });

    const result = await uploadCandidateDocument("wrong-user", "resume", pdfBuffer(), "application/pdf", "resume.pdf", "profile-direct");

    expect(result.documentId).toBe("doc-direct");
    expect(mocks.findByUserId).not.toHaveBeenCalled();
    expect(mocks.uploadFile).toHaveBeenCalledTimes(1);
    expect(mocks.createDocument).toHaveBeenCalledTimes(1);

    const createCall = mocks.createDocument.mock.calls[0][0];
    expect(createCall.profileId).toBe("profile-direct");
  });

  it("profileId parameter takes precedence over findByUserId result", async () => {
    mocks.findByUserId.mockResolvedValue({ id: "profile-from-lookup", user_id: "user-1" });
    mocks.uploadFile.mockResolvedValue({ storageKey: "profile-explicit/resume/test.pdf" });
    mocks.createDocument.mockResolvedValue({ id: "doc-explicit" });

    await uploadCandidateDocument("user-1", "resume", pdfBuffer(), "application/pdf", "resume.pdf", "profile-explicit");

    const createCall = mocks.createDocument.mock.calls[0][0];
    expect(createCall.profileId).toBe("profile-explicit");
  });
});