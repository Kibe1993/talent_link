import { describe, it, expect } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

function readSrc(relPath: string): string {
  const full = resolve(__dirname, "../../", relPath);
  if (!existsSync(full)) throw new Error(`File not found: ${full}`);
  return readFileSync(full, "utf8");
}

describe("admin user management — security invariants", () => {
  const routeFiles = [
    "app/api/v1/admin/users/route.ts",
    "app/api/v1/admin/users/[id]/route.ts",
    "app/api/v1/admin/users/[id]/grant-admin/route.ts",
    "app/api/v1/admin/users/[id]/revoke-admin/route.ts",
    "app/api/v1/admin/users/[id]/suspend/route.ts",
    "app/api/v1/admin/users/[id]/activate/route.ts",
  ];

  for (const file of routeFiles) {
    it(`${file}: calls requireAdmin()`, () => {
      const content = readSrc(file);
      expect(content).toContain("requireAdmin()");
    });
  }

  const mutationRoutes = [
    "app/api/v1/admin/users/[id]/grant-admin/route.ts",
    "app/api/v1/admin/users/[id]/revoke-admin/route.ts",
    "app/api/v1/admin/users/[id]/suspend/route.ts",
    "app/api/v1/admin/users/[id]/activate/route.ts",
  ];

  for (const file of mutationRoutes) {
    it(`${file}: calls checkApiRateLimit with sensitive tier`, () => {
      const content = readSrc(file);
      expect(content).toContain('tier: "sensitive"');
      expect(content).toContain("checkApiRateLimit");
    });
  }

  it("revokeAdmin checks self-revocation (principal.userId === id) before DB access", () => {
    const content = readSrc("lib/server/services/admin.service.ts");
    expect(content).toContain("principal.userId === id");
    const revokeAdminStart = content.indexOf("async revokeAdmin");
    const selfCheckPos = content.indexOf("principal.userId === id", revokeAdminStart);
    const deletePos = content.indexOf("userRolesRepository.delete", revokeAdminStart);
    expect(selfCheckPos).toBeGreaterThan(-1);
    expect(deletePos).toBeGreaterThan(-1);
    expect(selfCheckPos).toBeLessThan(deletePos);
  });

  it("revokeAdmin checks last-admin protection (countAdmins + ErrLastAdminProtection)", () => {
    const content = readSrc("lib/server/services/admin.service.ts");
    const revokeAdminStart = content.indexOf("async revokeAdmin");
    const countPos = content.indexOf("countAdmins()", revokeAdminStart);
    const errorPos = content.indexOf("ErrLastAdminProtection", revokeAdminStart);
    expect(countPos).toBeGreaterThan(-1);
    expect(errorPos).toBeGreaterThan(-1);
    expect(countPos).toBeLessThan(errorPos);
  });

  it("suspendUser checks self-suspension (principal.userId === id)", () => {
    const content = readSrc("lib/server/services/admin.service.ts");
    const suspendStart = content.indexOf("async suspendUser");
    const selfCheckPos = content.indexOf("principal.userId === id", suspendStart);
    expect(selfCheckPos).toBeGreaterThan(-1);
  });

  it("activateUser checks self-activation (principal.userId === id)", () => {
    const content = readSrc("lib/server/services/admin.service.ts");
    const activateStart = content.indexOf("async activateUser");
    const selfCheckPos = content.indexOf("principal.userId === id", activateStart);
    expect(selfCheckPos).toBeGreaterThan(-1);
  });

  it("grantAdmin is idempotent (returns early if already admin, no audit)", () => {
    const content = readSrc("lib/server/services/admin.service.ts");
    const grantStart = content.indexOf("async grantAdmin");
    const idempotentCheck = content.indexOf('existingRoles.includes("admin")', grantStart);
    expect(idempotentCheck).toBeGreaterThan(-1);
  });

  it("ErrLastAdminProtection uses 409 Conflict status", () => {
    const content = readSrc("lib/server/errors.ts");
    expect(content).toContain('ErrLastAdminProtection = new DomainError("last_admin_protection", 409');
  });

  it("AdminAction union includes user management variants", () => {
    const content = readSrc("lib/admin/actions.ts");
    expect(content).toContain('"user.grant_admin"');
    expect(content).toContain('"user.revoke_admin"');
    expect(content).toContain('"user.suspend"');
    expect(content).toContain('"user.activate"');
  });

  it("AdminFormAction union includes user.provision_admin", () => {
    const content = readSrc("lib/admin/actions.ts");
    expect(content).toContain('"user.provision_admin"');
  });

  it("usersRepository.listForAdmin uses parameterized SQL (no template interpolation)", () => {
    const content = readSrc("lib/server/repositories/users.repository.ts");
    const listStart = content.indexOf("async listForAdmin");
    const listEnd = content.indexOf("},", listStart);
    const methodContent = content.slice(listStart, listEnd);
    expect(methodContent).not.toContain("${");
  });

  it("usersRepository.countAdmins excludes deleted users", () => {
    const content = readSrc("lib/server/repositories/users.repository.ts");
    const countStart = content.indexOf("async countAdmins");
    const countEnd = content.indexOf("},", countStart);
    const methodContent = content.slice(countStart, countEnd);
    expect(methodContent).toContain("status != 'deleted'");
  });
});