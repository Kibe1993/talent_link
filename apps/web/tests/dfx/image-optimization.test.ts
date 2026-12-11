import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const webRoot = resolve(__dirname, "..", "..");
const nextConfigSource = readFileSync(resolve(webRoot, "next.config.ts"), "utf8");

describe("image optimization — DFX", () => {
  it("does not disable optimization globally", () => {
    expect(nextConfigSource).not.toMatch(/unoptimized\s*:\s*true/);
  });

  it("configures remotePatterns for Supabase storage", () => {
    expect(nextConfigSource).toContain("remotePatterns");
    expect(nextConfigSource).toContain("supabase.co");
  });

  it("includes a pathname constraint for public storage objects", () => {
    expect(nextConfigSource).toContain("/storage/v1/object/public/**");
  });

  it("supports both supabase.co and supabase.app hostnames", () => {
    expect(nextConfigSource).toContain("supabase.co");
    expect(nextConfigSource).toContain("supabase.app");
  });
});