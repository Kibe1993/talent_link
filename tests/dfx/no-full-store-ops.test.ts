import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

const webRoot = resolve(__dirname, "..", "..");

const PRODUCTION_DIRS = ["lib/server", "app/api"];

const FALLBACK_ALLOWED_DIR = "lib/marketplace";

function listTsFiles(dir: string, acc: string[] = []): string[] {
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
      listTsFiles(rel, acc);
    } else if (entry.endsWith(".ts") || entry.endsWith(".tsx")) {
      acc.push(rel);
    }
  }
  return acc;
}

const fullStoreOpsRegex = /\bstore\.(load|persist)\b/;

describe("no full-store ops in production paths — DFX", () => {
  const files = PRODUCTION_DIRS.flatMap((d) => listTsFiles(d));

  it("found production files to scan", () => {
    expect(files.length).toBeGreaterThan(0);
  });

  for (const file of files) {
    it(`${file} does not call store.load/store.persist directly`, () => {
      const source = read7bitSafe(file);
      expect(source).not.toMatch(fullStoreOpsRegex);
    });
  }

  it("file-store fallback lives under lib/marketplace only", () => {
    const fallbackFiles = listTsFiles(FALLBACK_ALLOWED_DIR);
    expect(fallbackFiles.length).toBeGreaterThan(0);
    const storeModule = fallbackFiles.find((f) => f.endsWith("store.ts"));
    expect(storeModule).toBeDefined();
  });
});

function read7bitSafe(file: string): string {
  return readFileSync(resolve(webRoot, file), "utf8");
}