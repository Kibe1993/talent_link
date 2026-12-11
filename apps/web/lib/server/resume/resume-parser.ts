import { extractFields, type ResumeExtractedFields } from "./field-extractors";

const TIMEOUT_MS = 15_000;

export type ResumeParseResult =
  | { ok: true; fields: ResumeExtractedFields }
  | { ok: false; reason: "parse_failed" | "unsupported" | "empty" };

export async function extract(bytes: Buffer, mimeType: string): Promise<ResumeParseResult> {
  if (mimeType !== "application/pdf") {
    return { ok: false, reason: "unsupported" };
  }

  try {
    const text = await Promise.race([
      extractPdfText(bytes),
      timeoutAfter(TIMEOUT_MS),
    ]);

    if (!text || !text.trim()) {
      return { ok: false, reason: "empty" };
    }

    const fields = extractFields(text);
    return { ok: true, fields };
  } catch {
    return { ok: false, reason: "parse_failed" };
  }
}

async function extractPdfText(bytes: Buffer): Promise<string> {
  const pdfParse = (await import("pdf-parse")).default;
  const result = await pdfParse(bytes);
  return result.text ?? "";
}

function timeoutAfter(ms: number): Promise<never> {
  return new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), ms));
}