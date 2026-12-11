import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const webRoot = resolve(__dirname, "..", "..");

function readPackageJson(): { dependencies?: Record<string, string>; devDependencies?: Record<string, string> } {
  const raw = readFileSync(resolve(webRoot, "package.json"), "utf8");
  return JSON.parse(raw) as { dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
}

function readFile(path: string): string {
  return readFileSync(resolve(webRoot, path), "utf8");
}

describe("code splitting — DFX", () => {
  describe("@tanstack/react-query removal", () => {
    it("is not listed in dependencies", () => {
      const pkg = readPackageJson();
      expect(pkg.dependencies?.["@tanstack/react-query"]).toBeUndefined();
    });

    it("is not listed in devDependencies", () => {
      const pkg = readPackageJson();
      expect(pkg.devDependencies?.["@tanstack/react-query"]).toBeUndefined();
    });

    it("ClientProviders does not wrap QueryClientProvider", () => {
      const source = readFile("components/ClientProviders.tsx");
      expect(source).not.toContain("QueryClientProvider");
      expect(source).not.toContain("react-query");
    });
  });

  describe("ClientProviders shape", () => {
    it("renders children directly with ToastContainer", () => {
      const source = readFile("components/ClientProviders.tsx");
      expect(source).toContain("ToastContainer");
      expect(source).toContain("children");
    });
  });
});