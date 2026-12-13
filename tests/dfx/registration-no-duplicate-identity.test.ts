import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const repoRoot = resolve(__dirname, "..", "..");

function readSource(relPath: string): string {
  return readFileSync(resolve(repoRoot, relPath), "utf8");
}

describe("DFX: registration never creates duplicate identity", () => {
  it("lib/marketplace/actions.ts does not call upsertFromWebhook", () => {
    const source = readSource("lib/marketplace/actions.ts");
    expect(source).not.toMatch(/\bupsertFromWebhook\b/);
  });

  it("lib/marketplace/actions.ts does not contain syncUserToSupabase", () => {
    const source = readSource("lib/marketplace/actions.ts");
    expect(source).not.toMatch(/\bsyncUserToSupabase\b/);
  });

  it("lib/marketplace/queries.ts does not call upsertFromWebhook", () => {
    const source = readSource("lib/marketplace/queries.ts");
    expect(source).not.toMatch(/\bupsertFromWebhook\b/);
  });

  it("lib/server/services/webhooks.service.ts DOES call upsertFromWebhook", () => {
    const source = readSource("lib/server/services/webhooks.service.ts");
    expect(source).toMatch(/\bupsertFromWebhook\b/);
  });

  it("lib/marketplace/queries.ts does not call userRolesRepository.insert", () => {
    const source = readSource("lib/marketplace/queries.ts");
    expect(source).not.toMatch(/userRolesRepository\.insert/);
  });
});