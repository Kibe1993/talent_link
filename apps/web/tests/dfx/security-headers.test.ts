import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

describe("security headers in next.config.ts", () => {
  const configContent = readFileSync(resolve(__dirname, "../../next.config.ts"), "utf8");

  it("sets X-Content-Type-Options: nosniff", () => {
    expect(configContent).toContain("X-Content-Type-Options");
    expect(configContent).toContain("nosniff");
  });

  it("sets X-Frame-Options: DENY", () => {
    expect(configContent).toContain("X-Frame-Options");
    expect(configContent).toContain("DENY");
  });

  it("sets Referrer-Policy: no-referrer", () => {
    expect(configContent).toContain("Referrer-Policy");
    expect(configContent).toContain("no-referrer");
  });

  it("applies headers to all routes via /(.*) source", () => {
    expect(configContent).toContain("source: \"/(.*)\"");
  });
});