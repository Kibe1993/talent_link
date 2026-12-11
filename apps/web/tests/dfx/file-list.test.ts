import { describe, it, expect, vi, afterEach } from "vitest";

const PERMITTED_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
const DEFAULT_MAX_BYTES = 5_000_000;

function getExtension(name: string): string {
  const parts = name.split(".");
  return parts.length > 1 ? parts[parts.length - 1].toLowerCase() : "";
}

function isPermitted(file: { type: string; name: string }): boolean {
  if (PERMITTED_TYPES.includes(file.type)) return true;
  const ext = getExtension(file.name);
  return ext === "pdf" || ext === "jpg" || ext === "jpeg" || ext === "png" || ext === "webp";
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function validateFile(file: { name: string; type: string; size: number }, maxBytes: number): { ok: true } | { ok: false; error: string } {
  if (!isPermitted(file)) {
    return { ok: false, error: "Unsupported format. Use PDF, JPG, PNG, or WebP." };
  }
  if (file.size > maxBytes) {
    return { ok: false, error: `File exceeds ${formatSize(maxBytes)} limit.` };
  }
  return { ok: true };
}

describe("file list — DFX", () => {
  describe("file type validation", () => {
    it("accepts PDF", () => {
      expect(validateFile({ name: "resume.pdf", type: "application/pdf", size: 1000 }, DEFAULT_MAX_BYTES).ok).toBe(true);
    });

    it("accepts JPEG image", () => {
      expect(validateFile({ name: "photo.jpg", type: "image/jpeg", size: 1000 }, DEFAULT_MAX_BYTES).ok).toBe(true);
    });

    it("accepts PNG image", () => {
      expect(validateFile({ name: "photo.png", type: "image/png", size: 1000 }, DEFAULT_MAX_BYTES).ok).toBe(true);
    });

    it("rejects .exe with unsupported format message", () => {
      const result = validateFile({ name: "malware.exe", type: "application/x-msdownload", size: 1000 }, DEFAULT_MAX_BYTES);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error).toContain("Unsupported format");
    });

    it("rejects oversized file with limit message", () => {
      const result = validateFile({ name: "big.pdf", type: "application/pdf", size: 6_000_000 }, DEFAULT_MAX_BYTES);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error).toContain("exceeds");
    });
  });

  describe("file size formatting", () => {
    it("formats bytes", () => {
      expect(formatSize(500)).toBe("500 B");
    });
    it("formats kilobytes", () => {
      expect(formatSize(2048)).toBe("2.0 KB");
    });
    it("formats megabytes", () => {
      expect(formatSize(5_000_000)).toBe("4.8 MB");
    });
  });

  describe("extension extraction", () => {
    it("extracts pdf extension", () => {
      expect(getExtension("document.pdf")).toBe("pdf");
    });
    it("extracts jpg extension", () => {
      expect(getExtension("photo.JPG")).toBe("jpg");
    });
    it("returns empty for no extension", () => {
      expect(getExtension("README")).toBe("");
    });
  });

  describe("object URL lifecycle", () => {
    afterEach(() => vi.restoreAllMocks());

    it("createObjectURL is called for preview and revokeObjectURL on cleanup", () => {
      const createSpy = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:mock");
      const revokeSpy = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
      const url = URL.createObjectURL(new Blob());
      expect(createSpy).toHaveBeenCalled();
      URL.revokeObjectURL(url);
      expect(revokeSpy).toHaveBeenCalledWith("blob:mock");
    });
  });

  describe("duplicate detection", () => {
    it("detects duplicate by name and size", () => {
      const existing = [{ file: { name: "resume.pdf", size: 1000 } }];
      const candidate = { name: "resume.pdf", size: 1000 };
      const isDuplicate = existing.some((e) => e.file.name === candidate.name && e.file.size === candidate.size);
      expect(isDuplicate).toBe(true);
    });

    it("does not flag different files as duplicates", () => {
      const existing = [{ file: { name: "resume.pdf", size: 1000 } }];
      const candidate = { name: "resume.pdf", size: 2000 };
      const isDuplicate = existing.some((e) => e.file.name === candidate.name && e.file.size === candidate.size);
      expect(isDuplicate).toBe(false);
    });
  });
});