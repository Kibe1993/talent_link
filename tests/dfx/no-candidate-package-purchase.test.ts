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
const employerAppFiles = listFiles("app/employer");

const PACKAGE_CARD_IMPORT = /PackageCard/;
const BEGIN_PAYMENT_CALL = /\bbeginPayment\b/;

describe("no candidate-facing package purchase — DFX invariant", () => {
  it("found candidate app files to scan", () => {
    expect(candidateAppFiles.length).toBeGreaterThan(0);
  });

  it("no file under app/candidate imports or renders PackageCard", () => {
    const offenders = candidateAppFiles.filter((f) => PACKAGE_CARD_IMPORT.test(read(f)));
    expect(offenders).toEqual([]);
  });

  it("no file under app/candidate calls the employer beginPayment action", () => {
    const offenders = candidateAppFiles.filter((f) => BEGIN_PAYMENT_CALL.test(read(f)));
    expect(offenders).toEqual([]);
  });

  it("employer pricing still uses PackageCard (invariant is candidate-only)", () => {
    const employerPricing = employerAppFiles.find((f) => /pricing/i.test(f));
    expect(employerPricing).toBeDefined();
    if (employerPricing) {
      expect(PACKAGE_CARD_IMPORT.test(read(employerPricing))).toBe(true);
    }
  });
});