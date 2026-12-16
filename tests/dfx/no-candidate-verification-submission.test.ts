import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

const webRoot = resolve(__dirname, "..", "..");

function listFiles(dir: string, acc: string[] = []): string[] {
  const abs = resolve(webRoot, dir);
  let entries: string[];
  try {
    entries = readdirSync(abs);
  } catch {
    return acc;
  }
  for (const entry of entries) {
    const full = join(abs, entry);
    const rel = `${dir}/${entry}`;
    if (statSync(full).isDirectory()) {
      if (entry === "node_modules" || entry === ".next") continue;
      listFiles(rel, acc);
    } else if (entry.endsWith(".ts") || entry.endsWith(".tsx")) {
      acc.push(rel);
    }
  }
  return acc;
}

function read(file: string): string {
  return readFileSync(resolve(webRoot, file), "utf8");
}

const candidateAppFiles = listFiles("app/candidate");
const apiFiles = listFiles("app/api");

const VERIFICATION_UPLOADER_IMPORT = /VerificationDocumentUploader/;
const CANDIDATE_VERIFICATION_SUBMIT_ACTION = /submitVerificationDocumentsAction|uploadVerificationDocument|submitVerification/;

describe("no candidate-side verification submission endpoint — DFX invariant", () => {
  it("found candidate app files to scan", () => {
    expect(candidateAppFiles.length).toBeGreaterThan(0);
  });

  it("no file under app/candidate imports VerificationDocumentUploader", () => {
    const offenders = candidateAppFiles.filter((f) => VERIFICATION_UPLOADER_IMPORT.test(read(f)));
    expect(offenders).toEqual([]);
  });

  it("no file under app/candidate references a candidate verification submit action", () => {
    const offenders = candidateAppFiles.filter((f) => CANDIDATE_VERIFICATION_SUBMIT_ACTION.test(read(f)));
    expect(offenders).toEqual([]);
  });

  it("no API route under app/api exposes a candidate verification upload endpoint", () => {
    const offenders = apiFiles.filter((f) => /verification/i.test(f) && !/admin/i.test(f) && !/cron/i.test(f) && /candidate/i.test(read(f)));
    expect(offenders).toEqual([]);
  });

  it("admin verification route remains the only verification submission path", () => {
    const adminVerification = apiFiles.filter((f) => /admin/i.test(f) && /verification/i.test(f));
    expect(adminVerification.length).toBeGreaterThan(0);
  });
});