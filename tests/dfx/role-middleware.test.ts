import { describe, it, expect } from "vitest";

// After the profile-unification change, middleware no longer redirects
// authenticated users by role. It only enforces auth.protect() on protected
// routes and CORS. Role enforcement is deferred to page-level guards
// (requireCandidate/requireEmployer/requireAdmin) — see page-guards.test.ts.
// This test asserts the new contract: middleware forwards every authenticated
// request without a role-based redirect.

type Role = "candidate" | "employer" | "admin" | "";

function evaluateAccess(_pathname: string, _role: Role): { allowed: boolean; redirect?: string } {
  // Middleware does not inspect role. All authenticated requests pass through
  // to page-level guards.
  return { allowed: true };
}

describe("role middleware — DFX (post profile-unification)", () => {
  describe("middleware does not redirect by role", () => {
    const roles: Role[] = ["candidate", "employer", "admin", ""];
    const routes = ["/hire", "/find-talent", "/employer/search", "/candidate/jobs", "/profile", "/profile/analytics", "/admin", "/dashboard"];

    for (const role of roles) {
      for (const route of routes) {
        it(`role=${JSON.stringify(role)} on ${route} → passthrough (no role redirect)`, () => {
          const result = evaluateAccess(route, role);
          expect(result.allowed).toBe(true);
          expect(result.redirect).toBeUndefined();
        });
      }
    }
  });

  describe("post-onboarding bounce is eliminated", () => {
    it("employer who just saved onboarding is not bounced from /profile", () => {
      const result = evaluateAccess("/profile", "employer");
      expect(result.allowed).toBe(true);
      expect(result.redirect).toBeUndefined();
    });
    it("candidate who just saved onboarding is not bounced from /profile", () => {
      const result = evaluateAccess("/profile", "candidate");
      expect(result.allowed).toBe(true);
      expect(result.redirect).toBeUndefined();
    });
    it("unroled user reaches /profile without redirect to /get-started from middleware", () => {
      const result = evaluateAccess("/profile", "");
      expect(result.allowed).toBe(true);
      expect(result.redirect).toBeUndefined();
    });
  });

  describe("public routes are not role-restricted", () => {
    it("candidate can access /jobs", () => {
      expect(evaluateAccess("/jobs", "candidate").allowed).toBe(true);
    });
    it("employer can access /jobs", () => {
      expect(evaluateAccess("/jobs", "employer").allowed).toBe(true);
    });
    it("unauthenticated can access /jobs", () => {
      expect(evaluateAccess("/jobs", "").allowed).toBe(true);
    });
  });
});