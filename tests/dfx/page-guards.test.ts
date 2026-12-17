import { describe, it, expect } from "vitest";
import { requireCandidate, requireEmployer, accessRedirect } from "@/lib/marketplace/accounts";
import type { Viewer } from "@/lib/marketplace/types";

function makeViewer(overrides: Partial<Viewer> & Pick<Viewer, "role" | "memberships">): Viewer {
  return {
    id: "user_test",
    email: "test@example.com",
    name: "Test User",
    accountReview: false,
    subscribed: false,
    plan: null,
    subscriptionExpiresAt: null,
    isAdmin: false,
    ...overrides,
  };
}

const candidateViewer = makeViewer({ role: "candidate", memberships: ["candidate"] });
const employerViewer = makeViewer({ role: "employer", memberships: ["employer"] });
const unroledViewer = makeViewer({ role: null, memberships: [] });
const dualActiveEmployer = makeViewer({ role: "employer", memberships: ["candidate", "employer"] });
const dualActiveCandidate = makeViewer({ role: "candidate", memberships: ["candidate", "employer"] });

describe("page-level guards — DFX (post profile-unification)", () => {
  describe("requireCandidate", () => {
    it("allows a candidate viewer", () => {
      expect(requireCandidate(candidateViewer)).toEqual({ ok: true });
    });
    it("denies an employer viewer with reason missing (no candidate membership)", () => {
      const result = requireCandidate(employerViewer);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.reason).toBe("missing");
    });
    it("denies a dual-membership viewer active as employer with reason other-account", () => {
      const result = requireCandidate(dualActiveEmployer);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.reason).toBe("other-account");
    });
    it("denies a signed-out viewer with reason signed-out", () => {
      const result = requireCandidate(null);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.reason).toBe("signed-out");
    });
    it("denies an unroled viewer with reason missing", () => {
      const result = requireCandidate(unroledViewer);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.reason).toBe("missing");
    });
  });

  describe("requireEmployer", () => {
    it("allows an employer viewer", () => {
      expect(requireEmployer(employerViewer)).toEqual({ ok: true });
    });
    it("denies a candidate viewer with reason missing (no employer membership)", () => {
      const result = requireEmployer(candidateViewer);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.reason).toBe("missing");
    });
    it("denies a dual-membership viewer active as candidate with reason other-account", () => {
      const result = requireEmployer(dualActiveCandidate);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.reason).toBe("other-account");
    });
    it("denies a signed-out viewer with reason signed-out", () => {
      const result = requireEmployer(null);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.reason).toBe("signed-out");
    });
    it("denies an unroled viewer with reason missing", () => {
      const result = requireEmployer(unroledViewer);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.reason).toBe("missing");
    });
  });

  describe("accessRedirect maps reasons to control-center routes", () => {
    it("signed-out → /sign-in/${account}", () => {
      expect(accessRedirect("candidate", "signed-out")).toBe("/sign-in/candidate");
      expect(accessRedirect("employer", "signed-out")).toBe("/sign-in/employer");
    });
    it("missing + unroled viewer → /get-started", () => {
      expect(accessRedirect("candidate", "missing", unroledViewer)).toBe("/get-started");
      expect(accessRedirect("employer", "missing", unroledViewer)).toBe("/get-started");
    });
    it("missing + roled viewer → /auth/${account}/continue", () => {
      expect(accessRedirect("candidate", "missing", employerViewer)).toBe("/auth/candidate/continue");
      expect(accessRedirect("employer", "missing", candidateViewer)).toBe("/auth/employer/continue");
    });
    it("other-account → /profile (unified control center)", () => {
      expect(accessRedirect("candidate", "other-account", employerViewer)).toBe("/profile");
      expect(accessRedirect("employer", "other-account", candidateViewer)).toBe("/profile");
    });
    it("unknown reason → /profile", () => {
      expect(accessRedirect("candidate", "subscription", employerViewer)).toBe("/profile");
    });
  });
});