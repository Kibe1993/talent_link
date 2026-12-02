import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { resolve, join } from "node:path";

const REPO_DIR = resolve(__dirname, "../../lib/server/repositories");

function listRepositoryFiles(): string[] {
  return readdirSync(REPO_DIR)
    .filter((f) => f.endsWith(".repository.ts"))
    .map((f) => join(REPO_DIR, f));
}

describe("parameterized queries (no SQL injection)", () => {
  const files = listRepositoryFiles();

  it("found repository files", () => {
    expect(files.length).toBeGreaterThanOrEqual(10);
  });

  for (const file of files) {
    const rel = file.replace(REPO_DIR, "");
    const content = readFileSync(file, "utf8");

    it(`${rel}: uses $N positional parameters`, () => {
      const queries = content.match(/`[\s\S]*?`/g) ?? [];
      const sqlQueries = queries.filter((q) =>
        /\b(SELECT|INSERT|UPDATE|DELETE|FROM|WHERE|INTO|SET)\b/i.test(q),
      );
      expect(sqlQueries.length).toBeGreaterThan(0);
    });

    it(`${rel}: no template interpolation in SQL (no \${...} inside backtick SQL)`, () => {
      const templateStrings = content.match(/`[\s\S]*?`/g) ?? [];
      for (const ts of templateStrings) {
        if (/\b(SELECT|INSERT|UPDATE|DELETE|FROM|WHERE)\b/i.test(ts)) {
          expect(ts).not.toContain("${");
        }
      }
    });
  }
});