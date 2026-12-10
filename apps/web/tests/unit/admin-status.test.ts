import { describe, expect, it } from "vitest";
import { resolveAdminStatus, isAdminStatus } from "@/lib/server/auth/admin-status";
import type { Principal } from "@/lib/server/auth/principal";
import type { currentUser } from "@clerk/nextjs/server";

type ClerkUser = Awaited<ReturnType<typeof currentUser>>;

function clerkUser(metadata?: { role?: string; adminRole?: string }): ClerkUser {
  if (metadata === undefined) return null;
  return { publicMetadata: metadata } as unknown as ClerkUser;
}

function principal(roles: Principal["roles"]): Principal {
  return {
    userId: "user-1",
    clerkUserId: "clerk-1",
    email: "test@example.com",
    roles,
  };
}

describe("resolveAdminStatus", () => {
  describe("metadata-based resolution", () => {
    it("returns admin when publicMetadata.role === 'admin'", () => {
      const status = resolveAdminStatus(clerkUser({ role: "admin" }), null);
      expect(status).toEqual({ kind: "admin", source: "clerk_metadata_role" });
    });

    it("returns not_admin when publicMetadata.role === 'not_admin'", () => {
      const status = resolveAdminStatus(clerkUser({ role: "not_admin" }), null);
      expect(status).toEqual({ kind: "not_admin", source: "clerk_metadata_role" });
    });

    it("returns admin when publicMetadata.adminRole === 'admin' (no role field)", () => {
      const status = resolveAdminStatus(clerkUser({ adminRole: "admin" }), null);
      expect(status).toEqual({ kind: "admin", source: "clerk_metadata_admin_role" });
    });

    it("returns not_admin when publicMetadata.adminRole === 'not_admin'", () => {
      const status = resolveAdminStatus(clerkUser({ adminRole: "not_admin" }), null);
      expect(status).toEqual({ kind: "not_admin", source: "clerk_metadata_admin_role" });
    });

    it("prefers role over adminRole when both are set", () => {
      const status = resolveAdminStatus(clerkUser({ role: "not_admin", adminRole: "admin" }), null);
      expect(status).toEqual({ kind: "not_admin", source: "clerk_metadata_role" });
    });
  });

  describe("DB roles fallback", () => {
    it("returns admin from DB when metadata is indeterminate and principal has admin role", () => {
      const status = resolveAdminStatus(clerkUser({}), principal(["candidate", "admin"]));
      expect(status).toEqual({ kind: "admin", source: "db_user_roles" });
    });

    it("returns not_admin from DB when metadata is indeterminate and principal has no admin role", () => {
      const status = resolveAdminStatus(clerkUser({}), principal(["employer"]));
      expect(status).toEqual({ kind: "not_admin", source: "db_user_roles" });
    });

    it("returns admin from DB when clerkUser is null but principal has admin role", () => {
      const status = resolveAdminStatus(null, principal(["admin"]));
      expect(status).toEqual({ kind: "admin", source: "db_user_roles" });
    });
  });

  describe("indeterminate cases", () => {
    it("returns indeterminate when clerkUser is null and no principal", () => {
      const status = resolveAdminStatus(null, null);
      expect(status.kind).toBe("indeterminate");
    });

    it("returns indeterminate when metadata is absent and no principal", () => {
      const status = resolveAdminStatus(clerkUser({}), null);
      expect(status.kind).toBe("indeterminate");
    });

    it("returns indeterminate when clerkUser has no publicMetadata and no principal", () => {
      const status = resolveAdminStatus({} as ClerkUser, null);
      expect(status.kind).toBe("indeterminate");
    });
  });

  describe("isAdminStatus helper", () => {
    it("returns true for admin status", () => {
      expect(isAdminStatus({ kind: "admin", source: "clerk_metadata_role" })).toBe(true);
    });

    it("returns false for not_admin status", () => {
      expect(isAdminStatus({ kind: "not_admin", source: "db_user_roles" })).toBe(false);
    });

    it("returns false for indeterminate status", () => {
      expect(isAdminStatus({ kind: "indeterminate", reason: "no_metadata" })).toBe(false);
    });
  });
});