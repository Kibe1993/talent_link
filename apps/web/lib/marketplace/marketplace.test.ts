import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { canRevealPrivate, presentProfile } from "./access";
import { createSessionValue, readSessionValue } from "./session-token";
import { filterProfiles } from "./search";
import { openMarketplace } from "./store";
import type { Profile, Viewer } from "./types";
import { inspectUpload, resumePdf } from "./uploads";

const roots: string[] = [];

afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

function viewer(partial: Partial<Viewer> & Pick<Viewer, "role" | "subscribed">): Viewer {
  return {
    id: partial.id ?? "viewer",
    email: "person@example.co.ke",
    name: "Person",
    role: partial.role,
    memberships: partial.memberships ?? (partial.role ? [partial.role] : []),
    accountReview: partial.accountReview ?? false,
    subscribed: partial.subscribed,
    plan: partial.plan ?? null,
    subscriptionExpiresAt: partial.subscriptionExpiresAt ?? null,
  };
}

function sample(overrides: Partial<Profile> = {}): Profile {
  return {
    id: "amina-hassan",
    userId: "seed-amina",
    name: "Amina Hassan",
    headline: "Licensed electrician",
    category: "artisans",
    field: "Electricians",
    qualification: "Trade test",
    county: "Nairobi",
    years: 8,
    rateLabel: "Ksh 20+",
    bio: "Private background that mentions a referee.",
    skills: ["Domestic wiring"],
    phone: "+254712000101",
    email: "amina.hassan@example.co.ke",
    photoFile: null,
    resumeFile: "amina-hassan.pdf",
    resumeName: "Amina-Hassan-resume.pdf",
    ...overrides,
  };
}

describe("profile privacy", () => {
  it("hides contact details and the resume from anonymous visitors", () => {
    const view = presentProfile(sample(), null);
    expect(view.phone).toBeNull();
    expect(view.email).toBeNull();
    expect(view.bio).toBeNull();
    expect(view.resumeUrl).toBeNull();
    expect(view.locked).toBe(true);
    expect(view.hasResume).toBe(true);
    expect(JSON.stringify(view)).not.toContain("712000101");
  });

  it("opens a profile for a subscribed employer and for the candidate who owns it", () => {
    const employer = viewer({ id: "user-member", role: "employer", subscribed: true });
    const owner = viewer({ id: "seed-amina", role: "candidate", subscribed: false });
    const browsing = viewer({ id: "user-employer", role: "employer", subscribed: false });
    expect(canRevealPrivate(employer, "seed-amina")).toBe(true);
    expect(canRevealPrivate(owner, "seed-amina")).toBe(true);
    expect(canRevealPrivate(browsing, "seed-amina")).toBe(false);
    expect(presentProfile(sample(), employer).phone).toBe("+254712000101");
    expect(canRevealPrivate(null, "seed-amina")).toBe(false);
    expect(canRevealPrivate(viewer({ id: "other", role: "candidate", subscribed: false }), "seed-amina")).toBe(false);
    expect(canRevealPrivate(viewer({ role: "employer", subscribed: false }), "seed-amina")).toBe(false);
    expect(presentProfile(sample(), viewer({ role: "employer", subscribed: false })).email).toBeNull();
    expect(presentProfile(sample(), viewer({ role: "candidate", subscribed: true })).phone).toBeNull();
    expect(presentProfile(sample(), employer).resumeUrl).toBe("/media/resumes/amina-hassan");
  });
});

describe("search", () => {
  const profiles = [
    sample(),
    sample({
      id: "faith-njeri",
      userId: "seed-faith",
      name: "Faith Njeri",
      headline: "Architect for residential drawings",
      field: "Architects",
      category: "professionals",
      qualification: "PhD",
      county: "Nairobi",
      phone: "+254712000108",
    }),
  ];

  it("filters by qualification and field without matching private phone numbers", () => {
    expect(filterProfiles(profiles, { qualification: "PhD" }).map((item) => item.id)).toEqual(["faith-njeri"]);
    expect(filterProfiles(profiles, { field: "Electricians", county: "Nairobi" })).toHaveLength(1);
    expect(filterProfiles(profiles, { q: "712000101" })).toHaveLength(0);
    expect(filterProfiles(profiles, { q: "electrician nairobi" })).toHaveLength(1);
  });
});

describe("session tokens", () => {
  it("round-trips a user id and rejects a tampered token", () => {
    const token = createSessionValue("user-member", 1_000);
    expect(readSessionValue(token, 1_000)).toBe("user-member");
    expect(readSessionValue(token, 1_000 + 15 * 24 * 60 * 60 * 1000)).toBeNull();
    expect(readSessionValue(token.replace("user-member", "user-other"), 1_000)).toBeNull();
  });
});

describe("uploads", () => {
  it("accepts a real pdf and png and rejects a renamed text file", () => {
    expect(inspectUpload(resumePdf("Amina Hassan"), "application/pdf", "resume").ok).toBe(true);
    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      "base64",
    );
    expect(inspectUpload(png, "image/png", "photo").ok).toBe(true);
    expect(inspectUpload(Buffer.from("not a pdf"), "application/pdf", "resume").ok).toBe(false);
    expect(inspectUpload(Buffer.from("<svg></svg>"), "image/svg+xml", "photo").ok).toBe(false);
  });
});

describe("marketplace store", () => {
  it("keeps resumes private until the employer subscribes, and stores an uploaded photo", async () => {
    const root = await mkdtemp(path.join(tmpdir(), "hra-"));
    roots.push(root);
    const market = openMarketplace(root);
    const anonymous = await market.profile("amina-hassan");
    expect(anonymous?.phone).toBe("+254712000101");
    expect(presentProfile(anonymous!, null).phone).toBeNull();

    const employer = await market.login("employer@hrassistant.ke", "talent-link");
    const member = await market.login("member@hrassistant.ke", "talent-link");
    expect(employer?.role).toBe("employer");
    expect((await market.viewer(employer!.id))?.subscribed).toBe(false);
    expect((await market.viewer(member!.id))?.subscribed).toBe(true);

    const started = await market.startPayment(
      employer!,
      { plan: "monthly", provider: "mpesa", phone: "254712000111" },
      "sandbox",
      "http://localhost:3000",
    );
    expect(started.ok).toBe(true);
    if (!started.ok) {
      return;
    }
    expect((await market.viewer(employer!.id))?.subscribed).toBe(false);
    const stranger = await market.register({
      name: "Other Employer",
      email: "other@hrassistant.ke",
      password: "talent-link",
      role: "employer",
    });
    expect(stranger.ok).toBe(true);
    if (!stranger.ok) {
      return;
    }
    expect((await market.completeSandbox(stranger.user, started.payment.id)).ok).toBe(false);
    const paid = await market.completeSandbox(employer!, started.payment.id);
    expect(paid.ok).toBe(true);
    expect((await market.viewer(employer!.id))?.subscribed).toBe(true);
    const firstExpiry = (await market.viewer(employer!.id))?.subscriptionExpiresAt;
    const again = await market.startPayment(
      employer!,
      { plan: "monthly", provider: "paypal", phone: "" },
      "sandbox",
      "http://localhost:3000",
    );
    expect(again.ok).toBe(true);
    if (again.ok) {
      expect((await market.completeSandbox(employer!, again.payment.id)).ok).toBe(true);
      const renewed = await market.viewer(employer!.id);
      expect(renewed?.subscribed).toBe(true);
      expect(renewed?.subscriptionExpiresAt && firstExpiry && renewed.subscriptionExpiresAt > firstExpiry).toBe(true);
    }

    const resume = await market.resume("amina-hassan");
    expect(resume?.bytes.subarray(0, 4).toString()).toBe("%PDF");

    const candidate = await market.register({
      name: "Nelly Wairimu",
      email: "nelly@example.co.ke",
      password: "talent-link",
      role: "candidate",
    });
    expect(candidate.ok).toBe(true);
    if (!candidate.ok) {
      return;
    }
    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      "base64",
    );
    const saved = await market.saveProfile(candidate.user, {
      name: "Nelly Wairimu",
      headline: "Cleaner for apartments in Kilimani.",
      category: "informal",
      field: "Cleaners",
      qualification: "Certificate",
      county: "Nairobi",
      years: "3",
      rateLabel: "Ksh 5",
      bio: "Nelly has cleaned furnished apartments for three years and can start on Mondays.",
      skills: "Apartments, Laundry",
      phone: "+254712000199",
      email: "nelly@example.co.ke",
      photo: { bytes: png, mime: "image/png" },
      resume: { bytes: resumePdf("Nelly Wairimu"), mime: "application/pdf", filename: "nelly.pdf" },
    });
    expect(saved.ok).toBe(true);
    if (!saved.ok) {
      return;
    }
    const photo = await market.photo(saved.id);
    expect(photo?.type).toBe("image/png");
    const found = await market.search({ q: "Nelly" });
    expect(found).toHaveLength(1);
    expect(presentProfile(found[0], null).phone).toBeNull();
    expect(presentProfile(found[0], await market.viewer(employer!.id)).resumeUrl).toBe(`/media/resumes/${saved.id}`);
  });
});
