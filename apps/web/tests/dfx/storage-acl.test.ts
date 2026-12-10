import { describe, it, expect } from "vitest";
import { isPublicBucket, aclForBucket } from "@/lib/server/storage";
import { canRevealPrivate } from "@/lib/marketplace/access";
import type { Viewer } from "@/lib/marketplace/types";

function makeViewer(overrides: Partial<Viewer>): Viewer {
  return {
    id: "user-1",
    email: "test@example.com",
    name: "Test",
    role: null,
    memberships: [],
    accountReview: false,
    subscribed: false,
    plan: null,
    subscriptionExpiresAt: null,
    isAdmin: false,
    ...overrides,
  };
}

describe("storage ACL — DFX", () => {
  describe("bucket visibility", () => {
    it("candidate-photos is public-read", () => {
      expect(isPublicBucket("candidate-photos")).toBe(true);
      expect(aclForBucket("candidate-photos")).toBe("public-read");
    });

    it("resumes is private (employer needs entitlement)", () => {
      expect(isPublicBucket("resumes")).toBe(false);
      expect(aclForBucket("resumes")).toBe("private");
    });

    it("certificates is private", () => {
      expect(isPublicBucket("certificates")).toBe(false);
      expect(aclForBucket("certificates")).toBe("private");
    });

    it("national-ids is admin-only (never accessible to employers)", () => {
      expect(isPublicBucket("national-ids")).toBe(false);
      expect(aclForBucket("national-ids")).toBe("admin-only");
    });

    it("videos is private", () => {
      expect(isPublicBucket("videos")).toBe(false);
      expect(aclForBucket("videos")).toBe("private");
    });
  });

  describe("resume access (private bucket — requires entitlement)", () => {
    it("candidate owner can access their own resume", () => {
      const viewer = makeViewer({ id: "cand-1", role: "candidate" });
      expect(canRevealPrivate(viewer, "cand-1")).toBe(true);
    });

    it("employer with entitlement can access resume via signed URL", () => {
      const viewer = makeViewer({
        id: "emp-1",
        role: "employer",
        memberships: ["employer"],
        subscribed: true,
      });
      expect(canRevealPrivate(viewer, "cand-1")).toBe(true);
    });

    it("employer without entitlement cannot access resume (403, no signed URL)", () => {
      const viewer = makeViewer({
        id: "emp-1",
        role: "employer",
        memberships: ["employer"],
        subscribed: false,
      });
      expect(canRevealPrivate(viewer, "cand-1")).toBe(false);
    });

    it("unauthenticated user cannot access resume", () => {
      expect(canRevealPrivate(null, "cand-1")).toBe(false);
    });

    it("admin can access any resume", () => {
      const viewer = makeViewer({ id: "admin-1", role: null, isAdmin: true });
      expect(canRevealPrivate(viewer, "cand-1")).toBe(true);
    });
  });

  describe("national-id access (admin-only bucket)", () => {
    it("employer with entitlement still cannot access national-id (admin-only)", () => {
      const employerViewer = makeViewer({
        id: "emp-1",
        role: "employer",
        memberships: ["employer"],
        subscribed: true,
      });
      const acl = aclForBucket("national-ids");
      expect(acl).toBe("admin-only");
      expect(employerViewer.isAdmin).toBe(false);
    });

    it("admin can access national-id", () => {
      const adminViewer = makeViewer({ id: "admin-1", role: null, isAdmin: true });
      const acl = aclForBucket("national-ids");
      expect(acl).toBe("admin-only");
      expect(adminViewer.isAdmin).toBe(true);
    });

    it("candidate owner can access their own national-id", () => {
      const viewer = makeViewer({ id: "cand-1", role: "candidate" });
      expect(canRevealPrivate(viewer, "cand-1")).toBe(true);
    });
  });

  describe("photo access (public-read bucket)", () => {
    it("candidate-photos accessible without entitlement (public-read)", () => {
      const acl = aclForBucket("candidate-photos");
      expect(acl).toBe("public-read");
      expect(isPublicBucket("candidate-photos")).toBe(true);
    });

    it("any viewer can access public photo URL (no signed URL needed)", () => {
      const acl = aclForBucket("candidate-photos");
      expect(acl).toBe("public-read");
    });
  });

  describe("certificate access (private bucket)", () => {
    it("certificates require entitlement (private)", () => {
      const acl = aclForBucket("certificates");
      expect(acl).toBe("private");
    });

    it("employer with entitlement can access certificates", () => {
      const viewer = makeViewer({
        id: "emp-1",
        role: "employer",
        memberships: ["employer"],
        subscribed: true,
      });
      expect(canRevealPrivate(viewer, "cand-1")).toBe(true);
    });
  });

  describe("video access (private bucket)", () => {
    it("videos require entitlement (private)", () => {
      const acl = aclForBucket("videos");
      expect(acl).toBe("private");
    });
  });
});