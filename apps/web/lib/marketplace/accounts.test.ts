import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { canRevealPrivate, presentProfile } from "./access";
import { isAccount, requireActiveSubscription, requireCandidate, requireEmployer } from "./accounts";
import { openMarketplace } from "./store";
import type { Profile, Viewer } from "./types";

const roots: string[] = [];

afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

function viewer(partial: Partial<Viewer> & Pick<Viewer, "role" | "subscribed" | "memberships">): Viewer {
  return {
    id: partial.id ?? "viewer",
    email: "person@example.co.ke",
    name: "Person",
    role: partial.role,
    memberships: partial.memberships,
    accountReview: partial.accountReview ?? false,
    subscribed: partial.subscribed,
    plan: partial.plan ?? null,
    subscriptionExpiresAt: partial.subscriptionExpiresAt ?? null,
    isAdmin: partial.isAdmin ?? false,
  };
}

describe("account memberships", () => {
  it("creates only the requested membership and does not duplicate it", async () => {
    const root = await mkdtemp(path.join(tmpdir(), "hra-"));
    roots.push(root);
    const market = openMarketplace(root);
    const candidate = await market.register({
      name: "Asha Njeri",
      email: "asha@example.co.ke",
      password: "talent-link",
      role: "candidate",
    });
    const employer = await market.register({
      name: "Otieno Builders",
      email: "builders@example.co.ke",
      password: "talent-link",
      role: "employer",
    });
    expect(candidate.ok && candidate.user.memberships).toEqual(["candidate"]);
    expect(employer.ok && employer.user.memberships).toEqual(["employer"]);
    if (!candidate.ok) {
      return;
    }
    const again = await market.activateMembership(candidate.user.id, "candidate");
    expect(again.ok && again.user.memberships).toEqual(["candidate"]);
    const duplicate = await market.register({
      name: "Asha Njeri",
      email: "asha@example.co.ke",
      password: "talent-link",
      role: "employer",
    });
    expect(duplicate.ok).toBe(false);
  });

  it("signs each account into its own context and refuses the other dashboard", async () => {
    const root = await mkdtemp(path.join(tmpdir(), "hra-"));
    roots.push(root);
    const market = openMarketplace(root);
    const created = await market.register({
      name: "Asha Njeri",
      email: "asha@example.co.ke",
      password: "talent-link",
      role: "candidate",
    });
    expect(created.ok).toBe(true);
    if (!created.ok) {
      return;
    }
    const signedIn = await market.login("asha@example.co.ke", "talent-link");
    const candidate = await market.resolveAccount(signedIn!.id, "candidate");
    const employer = await market.resolveAccount(signedIn!.id, "employer");
    expect(candidate.ok && candidate.user.role).toBe("candidate");
    expect(employer.ok).toBe(false);
    expect(requireCandidate(candidate.ok ? candidate.user : null).ok).toBe(true);
    expect(requireEmployer(candidate.ok ? candidate.user : null).reason).toBe("missing");
    expect((await market.startPayment(signedIn!, { plan: "bronze", provider: "mpesa", phone: "0712000111" }, "sandbox", "http://localhost")).ok).toBe(false);
  });

  it("keeps a second membership explicit and switches without mixing permissions", async () => {
    const root = await mkdtemp(path.join(tmpdir(), "hra-"));
    roots.push(root);
    const market = openMarketplace(root);
    const created = await market.register({
      name: "Asha Njeri",
      email: "asha@example.co.ke",
      password: "talent-link",
      role: "candidate",
    });
    if (!created.ok) {
      return;
    }
    const both = await market.activateMembership(created.user.id, "employer");
    expect(both.ok && both.user.memberships.sort()).toEqual(["candidate", "employer"]);
    expect(both.ok && both.user.role).toBe("employer");
    expect(requireCandidate(both.ok ? both.user : null).reason).toBe("other-account");
    const profile = {
      name: "Asha Njeri",
      headline: "Cleaner in Kilimani",
      category: "informal",
      field: "Cleaners",
      qualification: "Certificate",
      county: "Nairobi",
      years: "3",
      availability: "full-time",
      visible: true,
      rateLabel: "Ksh 5",
      bio: "Asha has cleaned furnished apartments for three years and can start on Mondays.",
      skills: "Apartments",
      phone: "+254712000199",
      email: "asha@example.co.ke",
      photo: null,
      resume: null,
    };
    expect((await market.saveProfile(both.ok ? both.user : created.user, profile)).ok).toBe(false);
    const back = await market.resolveAccount(created.user.id, "candidate");
    expect(back.ok && back.user.role).toBe("candidate");
    expect(requireEmployer(back.ok ? back.user : null).reason).toBe("other-account");
    expect((await market.saveProfile(back.ok ? back.user : created.user, profile)).ok).toBe(true);
  });

  it("migrates a legacy role once and does not invent the other account", async () => {
    const root = await mkdtemp(path.join(tmpdir(), "hra-"));
    roots.push(root);
    const market = openMarketplace(root);
    await market.viewer("missing");
    const file = path.join(root, "store.json");
    const db = JSON.parse(await readFile(file, "utf8"));
    db.users.push({
      id: "legacy-one",
      email: "legacy@example.co.ke",
      name: "Legacy Employer",
      passwordHash: "x",
      role: "employer",
      createdAt: "2026-01-01T00:00:00.000Z",
    });
    db.users.push({
      id: "conflict-one",
      email: "conflict@example.co.ke",
      name: "Conflict",
      passwordHash: "x",
      role: "employer",
      createdAt: "2026-01-01T00:00:00.000Z",
      memberships: [{ id: "m1", accountType: "candidate", status: "active", createdAt: "2026-01-01T00:00:00.000Z" }],
      activeAccount: "candidate",
    });
    await writeFile(file, JSON.stringify(db));
    const legacy = await market.viewer("legacy-one");
    const conflict = await market.viewer("conflict-one");
    expect(legacy?.memberships).toEqual(["employer"]);
    expect(legacy?.accountReview).toBe(false);
    expect(conflict?.memberships).toEqual(["candidate"]);
    expect(conflict?.role).toBe("candidate");
    expect(conflict?.accountReview).toBe(true);
    expect(isAccount("admin")).toBe(false);
    expect(isAccount("staff")).toBe(false);
  });

  it("does not grant a membership when Clerk identity is synchronized", async () => {
    const root = await mkdtemp(path.join(tmpdir(), "hra-"));
    roots.push(root);
    const market = openMarketplace(root);
    const created = await market.register({
      name: "Asha Njeri",
      email: "asha@example.co.ke",
      password: "talent-link",
      role: "candidate",
    });
    if (!created.ok) {
      return;
    }
    const synced = await market.syncClerk({ clerkId: "user_clerk", email: "asha@example.co.ke", name: "Asha Njeri" });
    expect(synced?.memberships).toEqual(["candidate"]);
    expect(synced?.role).toBe("candidate");
    const fresh = await market.syncClerk({ clerkId: "user_new", email: "new@example.co.ke", name: "New Person" });
    expect(fresh?.memberships).toEqual([]);
    expect(fresh?.role).toBeNull();
    const repeated = await market.syncClerk({ clerkId: "user_new", email: "new@example.co.ke", name: "New Person" });
    expect(repeated?.memberships).toEqual([]);
  });

  it("hides contacts without an active employer subscription and shows them with one", async () => {
    const root = await mkdtemp(path.join(tmpdir(), "hra-"));
    roots.push(root);
    const market = openMarketplace(root);
    const profile = (await market.profile("amina-hassan")) as Profile;
    const employer = await market.login("employer@hrassistant.ke", "talent-link");
    const member = await market.viewer("user-member");
    expect(canRevealPrivate(employer ? await market.viewer(employer.id) : null, profile.userId)).toBe(false);
    expect(presentProfile(profile, member).phone).toBe(profile.phone);
    const file = path.join(root, "store.json");
    const db = JSON.parse(await readFile(file, "utf8"));
    db.subscriptions[0].expiresAt = "2000-01-01T00:00:00.000Z";
    await writeFile(file, JSON.stringify(db));
    const expired = await market.viewer("user-member");
    expect(expired?.subscribed).toBe(false);
    expect(presentProfile(profile, expired).phone).toBeNull();
    expect(requireActiveSubscription(expired).reason).toBe("subscription");
    expect(requireActiveSubscription(viewer({ role: "candidate", memberships: ["candidate"], subscribed: true })).reason).toBe("missing");
  });
});
