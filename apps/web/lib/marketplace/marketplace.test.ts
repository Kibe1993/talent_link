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
    isAdmin: partial.isAdmin ?? false,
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
    availability: "full-time",
    visible: true,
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

  it("reveals full profile to an admin regardless of subscription", () => {
    const admin = viewer({ id: "admin-user", role: "candidate", subscribed: false, isAdmin: true });
    expect(canRevealPrivate(admin, "seed-amina")).toBe(true);
    const view = presentProfile(sample(), admin);
    expect(view.locked).toBe(false);
    expect(view.phone).toBe("+254712000101");
    expect(view.email).toBe("amina.hassan@example.co.ke");
    expect(view.bio).toBe("Private background that mentions a referee.");
    expect(view.resumeUrl).toBe("/media/resumes/amina-hassan");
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
    expect(filterProfiles(profiles, { availability: "part-time" })).toHaveLength(0);
    expect(filterProfiles([sample({ visible: false })], {})).toHaveLength(0);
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
  it("starts production stores empty when SEED_DEMO_DATA=false", async () => {
    const root = await mkdtemp(path.join(tmpdir(), "hra-prod-"));
    roots.push(root);
    const previous = process.env.NODE_ENV;
    const previousSeed = process.env.SEED_DEMO_DATA;
    Reflect.set(process.env, "NODE_ENV", "production");
    Reflect.set(process.env, "SEED_DEMO_DATA", "false");
    try {
      const market = openMarketplace(root);
      expect(await market.search({})).toEqual([]);
      expect(await market.jobs()).toEqual([]);
    } finally {
      if (previous === undefined) Reflect.deleteProperty(process.env, "NODE_ENV");
      else Reflect.set(process.env, "NODE_ENV", previous);
      if (previousSeed === undefined) Reflect.deleteProperty(process.env, "SEED_DEMO_DATA");
      else Reflect.set(process.env, "SEED_DEMO_DATA", previousSeed);
    }
  });

  it("persists employer saved candidates and prevents candidate accounts from saving", async () => {
    const root = await mkdtemp(path.join(tmpdir(), "hra-saved-"));
    roots.push(root);
    const market = openMarketplace(root);
    const employer = await market.register({ name: "Hiring Team", email: "hire@example.co.ke", password: "talent-link", role: "employer" });
    const candidate = await market.register({ name: "Skilled Worker", email: "worker@example.co.ke", password: "talent-link", role: "candidate" });
    expect(employer.ok && candidate.ok).toBe(true);
    if (!employer.ok || !candidate.ok) return;

    const profile = await market.saveProfile(candidate.user, {
      name: "Skilled Worker", headline: "Electrician for residential sites", category: "artisans", field: "Electricians",
      qualification: "Trade test", county: "Nairobi", years: "4", rateLabel: "Ksh 20+", bio: "Qualified electrician with residential installation experience.",
      availability: "full-time", visible: true, skills: "Wiring", phone: "+254712000100", email: "worker@example.co.ke", photo: null, resume: null,
    });
    expect(profile.ok).toBe(true);
    if (!profile.ok) return;

    expect((await market.setSavedCandidate(candidate.user, profile.id, true)).ok).toBe(false);
    expect((await market.setSavedCandidate(employer.user, profile.id, true)).ok).toBe(true);
    expect(await market.savedCandidateIdsFor(employer.user.id)).toEqual([profile.id]);
    expect((await market.savedProfilesFor(employer.user.id)).map((item) => item.id)).toEqual([profile.id]);
    expect((await market.setSavedCandidate(employer.user, profile.id, false)).ok).toBe(true);
    expect(await market.savedCandidateIdsFor(employer.user.id)).toEqual([]);
  });

  it("stores structured vacancy requirements for searchable job listings", async () => {
    const root = await mkdtemp(path.join(tmpdir(), "hra-jobs-"));
    roots.push(root);
    const market = openMarketplace(root);
    const employer = await market.register({ name: "Hiring Team", email: "jobs@example.co.ke", password: "talent-link", role: "employer" });
    expect(employer.ok).toBe(true);
    if (!employer.ok) return;
    const posted = await market.addJob(employer.user, {
      title: "Payroll assistant", description: "Support payroll, monthly reconciliation, and finance records.", category: "professionals",
      field: "Accountants", county: "Nairobi", qualification: "Certificate", employmentType: "part-time", skills: ["Payroll", "Excel"],
      experienceMinYears: 2, applicationDeadline: "2027-01-31",
    });
    expect(posted.ok).toBe(true);
    const jobs = await market.jobs();
    expect(jobs[0]).toMatchObject({ employmentType: "part-time", skills: ["Payroll", "Excel"], experienceMinYears: 2, applicationDeadline: "2027-01-31" });
  });

  it("accepts candidate applications once and restricts employer review to the job owner", async () => {
    const root = await mkdtemp(path.join(tmpdir(), "hra-applications-"));
    roots.push(root);
    const market = openMarketplace(root);
    const employer = await market.register({ name: "Hiring Team", email: "apply-jobs@example.co.ke", password: "talent-link", role: "employer" });
    const candidate = await market.register({ name: "Candidate", email: "apply-candidate@example.co.ke", password: "talent-link", role: "candidate" });
    const stranger = await market.register({ name: "Other Employer", email: "apply-other@example.co.ke", password: "talent-link", role: "employer" });
    if (!employer.ok || !candidate.ok || !stranger.ok) return;
    const profile = await market.saveProfile(candidate.user, {
      name: "Candidate", headline: "Accountant with payroll experience", category: "professionals", field: "Accountants",
      qualification: "Certificate", county: "Nairobi", years: "3", availability: "full-time", visible: true,
      rateLabel: "Ksh 100+", bio: "Accountant with three years of monthly payroll and reconciliation experience.", skills: "Payroll, Excel",
      phone: "+254712000201", email: "apply-candidate@example.co.ke", photo: null, resume: null,
    });
    if (!profile.ok) return;
    const job = await market.addJob(employer.user, {
      title: "Payroll assistant", description: "Support payroll, monthly reconciliation, and finance records.", category: "professionals",
      field: "Accountants", county: "Nairobi", qualification: "Certificate", employmentType: "part-time", skills: ["Payroll"],
      experienceMinYears: 1, applicationDeadline: null,
    });
    if (!job.ok) return;
    const postedJob = (await market.jobs())[0];
    expect((await market.applyForJob(candidate.user, postedJob.id, "I have relevant payroll experience.")).ok).toBe(true);
    expect((await market.applyForJob(candidate.user, postedJob.id, "I have relevant payroll experience.")).ok).toBe(false);
    const submitted = await market.applicationsForCandidate(candidate.user.id);
    expect(submitted).toHaveLength(1);
    expect((await market.applicationsForEmployer(candidate.user))).toBeNull();
    expect(await market.applicationsForEmployer(stranger.user)).toEqual([]);
    const applicationId = submitted[0].application.id;
    expect((await market.reviewApplication(stranger.user, applicationId, "reviewed")).ok).toBe(false);
    expect((await market.reviewApplication(employer.user, applicationId, "reviewed")).ok).toBe(true);
    expect((await market.applicationsForEmployer(employer.user))?.[0].application.status).toBe("reviewed");
  });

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
      { plan: "bronze", provider: "mpesa", phone: "254712000111" },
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
      { plan: "bronze", provider: "paypal", phone: "" },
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
      availability: "full-time",
      visible: true,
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
    const removal = await market.saveProfile(candidate.user, {
      name: "Nelly Wairimu", headline: "Cleaner for apartments in Kilimani.", category: "informal", field: "Cleaners",
      qualification: "Certificate", county: "Nairobi", years: "3", availability: "full-time", visible: true,
      rateLabel: "Ksh 5", bio: "Nelly has cleaned furnished apartments for three years and can start on Mondays.", skills: "Apartments, Laundry",
      phone: "+254712000199", email: "nelly@example.co.ke", photo: null, resume: null, removePhoto: true, removeResume: true,
    });
    expect(removal.ok).toBe(true);
    expect(await market.photo(saved.id)).toBeNull();
    expect(await market.resume(saved.id)).toBeNull();
  });
});
