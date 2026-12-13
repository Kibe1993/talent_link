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
  // Admins bypass role-based redirects.
  if (role === "admin") return { allowed: true };

  // Role-based redirects only apply when the role is definitively known
  // (candidate or employer). When the role is empty/null — which happens
  // before onboarding completes or after an account switch — authenticated
  // users visiting role-specific routes are redirected to /get-started
  // (safe pending state). Non-role-specific routes defer to page-level guards.
  if (role !== "candidate" && role !== "employer") {
    if (
      isEmployerRoute({ nextUrl: { pathname } } as never) ||
      isCandidateRoute({ nextUrl: { pathname } } as never)
    ) {
      return { allowed: false, redirect: "/get-started" };
    }
    return { allowed: true };
  }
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

  describe("authenticated with unknown role redirects to role chooser", () => {
    it("unknown role → redirected to /get-started for employer route", () => {
      const result = evaluateAccess("/hire", "");
      expect(result.allowed).toBe(false);
      expect(result.redirect).toBe("/get-started");
    });
    it("unknown role → redirected to /get-started for candidate route", () => {
      const result = evaluateAccess("/candidate/dashboard", "");
      expect(result.allowed).toBe(false);
      expect(result.redirect).toBe("/get-started");
    });
    it("unknown role → allowed through for non-role-specific route (page-level check handles auth)", () => {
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