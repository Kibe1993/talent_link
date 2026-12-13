import { describe, it, expect } from "vitest";
import { createRouteMatcher } from "@clerk/nextjs/server";

const isEmployerRoute = createRouteMatcher([
  "/employer(.*)",
  "/hire(.*)",
  "/find-talent(.*)",
]);

const isCandidateRoute = createRouteMatcher([
  "/candidate(.*)",
]);

const isAdminRoute = createRouteMatcher([
  "/admin(.*)",
]);

type Role = "candidate" | "employer" | "admin" | "";

function evaluateAccess(pathname: string, role: Role): { allowed: boolean; redirect?: string } {
  // Role-based redirects only apply when the role is definitively known
  // (candidate or employer). Unknown roles bypass middleware role checks —
  // the user is already authenticated, so page-level requireCandidate/
  // requireEmployer checks (which read the authoritative store) handle
  // authorization. This prevents bouncing an authenticated user whose
  // Clerk metadata role has not yet synced (e.g. right after saving
  // onboarding) to /get-started or /sign-in.
  if (role !== "candidate" && role !== "employer") return { allowed: true };
  if (isEmployerRoute({ nextUrl: { pathname } } as never) && role !== "employer") {
    return { allowed: false, redirect: "/candidate/dashboard" };
  }
  if (isCandidateRoute({ nextUrl: { pathname } } as never) && role !== "candidate") {
    return { allowed: false, redirect: "/employer/dashboard" };
  }
  return { allowed: true };
}

describe("role middleware — DFX", () => {
  describe("employer routes", () => {
    it("allows employer to access /hire", () => {
      expect(evaluateAccess("/hire", "employer").allowed).toBe(true);
    });
    it("allows employer to access /find-talent", () => {
      expect(evaluateAccess("/find-talent", "employer").allowed).toBe(true);
    });
    it("allows employer to access /employer/dashboard", () => {
      expect(evaluateAccess("/employer/dashboard", "employer").allowed).toBe(true);
    });
    it("denies candidate access to /hire and redirects to candidate dashboard", () => {
      const result = evaluateAccess("/hire", "candidate");
      expect(result.allowed).toBe(false);
      expect(result.redirect).toBe("/candidate/dashboard");
    });
    it("denies candidate access to /find-talent", () => {
      const result = evaluateAccess("/find-talent", "candidate");
      expect(result.allowed).toBe(false);
      expect(result.redirect).toBe("/candidate/dashboard");
    });
    it("denies candidate access to /employer/dashboard", () => {
      const result = evaluateAccess("/employer/dashboard", "candidate");
      expect(result.allowed).toBe(false);
      expect(result.redirect).toBe("/candidate/dashboard");
    });
  });

  describe("candidate routes", () => {
    it("allows candidate to access /candidate/dashboard", () => {
      expect(evaluateAccess("/candidate/dashboard", "candidate").allowed).toBe(true);
    });
    it("denies employer access to /candidate/dashboard and redirects to employer dashboard", () => {
      const result = evaluateAccess("/candidate/dashboard", "employer");
      expect(result.allowed).toBe(false);
      expect(result.redirect).toBe("/employer/dashboard");
    });
  });

  describe("admin access", () => {
    it("admin can access employer routes", () => {
      expect(evaluateAccess("/hire", "admin").allowed).toBe(true);
      expect(evaluateAccess("/employer/dashboard", "admin").allowed).toBe(true);
    });
    it("admin can access candidate routes", () => {
      expect(evaluateAccess("/candidate/dashboard", "admin").allowed).toBe(true);
    });
    it("admin can access admin routes", () => {
      expect(evaluateAccess("/admin", "admin").allowed).toBe(true);
    });
  });

  describe("authenticated with unknown role defers to page guards", () => {
    it("unknown role → allowed through middleware for employer route (page-level check handles auth)", () => {
      expect(evaluateAccess("/hire", "").allowed).toBe(true);
    });
    it("unknown role → allowed through middleware for candidate route (page-level check handles auth)", () => {
      expect(evaluateAccess("/candidate/dashboard", "").allowed).toBe(true);
    });
    it("unknown role → allowed through for non-role-specific route", () => {
      expect(evaluateAccess("/dashboard", "").allowed).toBe(true);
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