import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

const webRoot = resolve(__dirname, "..", "..");

const SERVER_DIRS = ["app", "lib/server"];

const ALLOWED_RELATIVE_FETCH_FILES = new Set([
  "components/notifications/MarkReadButton.tsx",
]);

function listTsFiles(dir: string, base: string, acc: string[] = []): string[] {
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
      listTsFiles(rel, base, acc);
    } else if (entry.endsWith(".ts") || entry.endsWith(".tsx")) {
      acc.push(rel);
    }
  }
  return acc;
}

const relativeFetchRegex = /fetch\s*\(\s*[`"']\/(?!\/)/;

describe("no relative fetch in server code — DFX", () => {
  const files = SERVER_DIRS.flatMap((d) => listTsFiles(d, d));

  it("found server files to scan", () => {
    expect(files.length).toBeGreaterThan(0);
  });

  for (const file of files) {
    it(`${file} does not fetch relative URLs`, () => {
      const source = readFileSync(resolve(webRoot, file), "utf8");
      const normalized = file.replace(/\\/g, "/");
      if (ALLOWED_RELATIVE_FETCH_FILES.has(normalized)) return;
      expect(source).not.toMatch(relativeFetchRegex);
    });
  }

  it("client-side relative fetches are explicitly allowlisted", () => {
    const markRead = readFileSync(resolve(webRoot, "components/notifications/MarkReadButton.tsx"), "utf8");
    expect(markRead).toContain('"use client"');
  });
});