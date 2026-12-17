import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { buildCsp } from "../../next.config";

describe("buildCsp() Content-Security-Policy directives", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  describe("development branch (NODE_ENV !== 'production')", () => {
    beforeEach(() => {
      vi.stubEnv("NODE_ENV", "development");
      vi.stubEnv(
        "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY",
        "pk_test_ZnVua3ktbGFtcHJleS0zODg5LmNsZXJrLmFjY291bnRzLmRldiQ",
      );
    });

    it("includes 'unsafe-eval' in script-src for React/Clerk dev mode", () => {
      const csp = buildCsp();
      expect(csp).toContain("'unsafe-eval'");
      const scriptSrc = csp.split(";").find((d) => d.trim().startsWith("script-src"));
      expect(scriptSrc).toContain("'unsafe-eval'");
    });

    it("includes blob: in script-src for Clerk blob workers", () => {
      const csp = buildCsp();
      const scriptSrc = csp.split(";").find((d) => d.trim().startsWith("script-src"));
      expect(scriptSrc).toContain("blob:");
    });

    it("includes https://cdn.protect.clerk.com in script-src and connect-src", () => {
      const csp = buildCsp();
      const scriptSrc = csp.split(";").find((d) => d.trim().startsWith("script-src"));
      const connectSrc = csp.split(";").find((d) => d.trim().startsWith("connect-src"));
      expect(scriptSrc).toContain("https://cdn.protect.clerk.com");
      expect(connectSrc).toContain("https://cdn.protect.clerk.com");
    });

    it("includes explicit worker-src 'self' blob: directive", () => {
      const csp = buildCsp();
      expect(csp).toContain("worker-src 'self' blob:");
    });

    it("includes https://*.clerk.accounts.dev in frame-src", () => {
      const csp = buildCsp();
      const frameSrc = csp.split(";").find((d) => d.trim().startsWith("frame-src"));
      expect(frameSrc).toContain("https://*.clerk.accounts.dev");
    });

    it("includes both Clerk wildcards in script-src, frame-src, and connect-src", () => {
      const csp = buildCsp();
      const scriptSrc = csp.split(";").find((d) => d.trim().startsWith("script-src"));
      const frameSrc = csp.split(";").find((d) => d.trim().startsWith("frame-src"));
      const connectSrc = csp.split(";").find((d) => d.trim().startsWith("connect-src"));
      for (const directive of [scriptSrc, frameSrc, connectSrc]) {
        expect(directive).toContain("https://*.clerk.accounts.dev");
        expect(directive).toContain("https://*.clerk.com");
      }
    });
  });

  describe("production branch (NODE_ENV === 'production')", () => {
    beforeEach(() => {
      vi.stubEnv("NODE_ENV", "production");
      vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "pk_live_c29tZXRob25nLmNsZXJrLmFjY291bnRzLmRldiQ");
    });

    it("does NOT include 'unsafe-eval' in any directive", () => {
      const csp = buildCsp();
      expect(csp).not.toContain("'unsafe-eval'");
    });

    it("still includes blob:, cdn.protect.clerk.com, worker-src, and both wildcards", () => {
      const csp = buildCsp();
      expect(csp).toContain("blob:");
      expect(csp).toContain("https://cdn.protect.clerk.com");
      expect(csp).toContain("worker-src 'self' blob:");
      expect(csp).toContain("https://*.clerk.accounts.dev");
      expect(csp).toContain("https://*.clerk.com");
    });
  });

  describe("prefix-classifier robustness (spec §5.5)", () => {
    const cases: Array<{ name: string; key: string }> = [
      { name: "pk_test_ key", key: "pk_test_ZnVua3ktbGFtcHJleS0zODg5LmNsZXJrLmFjY291bnRzLmRldiQ" },
      { name: "pk_live_ key", key: "pk_live_c29tZXRob25nLmNsZXJrLmFjY291bnRzLmRldiQ" },
      { name: "empty string", key: "" },
      { name: "unrecognized prefix", key: "malformed_key_without_prefix" },
    ];

    for (const { name, key } of cases) {
      it(`${name}: yields both wildcards, no malformed hostname, does not throw`, () => {
        vi.stubEnv("NODE_ENV", "development");
        vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", key);
        let csp: string;
        expect(() => {
          csp = buildCsp();
        }).not.toThrow();
        expect(csp!).toContain("https://*.clerk.accounts.dev");
        expect(csp!).toContain("https://*.clerk.com");
        // No malformed parsed hostname like https://<base64>$.clerk.com
        expect(csp!).not.toMatch(/https:\/\/[^*]+\$\.clerk\.com/);
      });
    }
  });

  describe("unchanged directives are byte-identical (spec §5.7)", () => {
    beforeEach(() => {
      vi.stubEnv("NODE_ENV", "development");
      vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "pk_test_dummy");
    });

    it("preserves default-src, style-src, img-src, font-src, media-src", () => {
      const csp = buildCsp();
      expect(csp).toContain("default-src 'self'");
      expect(csp).toContain("style-src 'self' 'unsafe-inline' https://fonts.googleapis.com");
      expect(csp).toContain("img-src 'self' data: blob: https: *.supabase.co *.supabase.app res.cloudinary.com");
      expect(csp).toContain("font-src 'self' data: https://fonts.gstatic.com https://fonts.googleapis.com");
      expect(csp).toContain("media-src 'self' https://res.cloudinary.com");
    });

    it("preserves frame-ancestors, object-src, base-uri, form-action, upgrade-insecure-requests", () => {
      const csp = buildCsp();
      expect(csp).toContain("frame-ancestors 'none'");
      expect(csp).toContain("object-src 'none'");
      expect(csp).toContain("base-uri 'self'");
      expect(csp).toContain("form-action 'self' https://*.clerk.com");
      expect(csp).toContain("upgrade-insecure-requests");
    });

    it("is non-empty and not universally permissive (no default-src *)", () => {
      const csp = buildCsp();
      expect(csp.length).toBeGreaterThan(0);
      expect(csp).not.toContain("default-src *");
    });
  });
});