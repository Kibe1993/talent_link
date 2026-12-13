import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { candidateEssentials, parseCandidateDetails, parseEmployerDetails } from "./onboarding";
import { emptyCandidateDetails } from "./onboarding";
import { openMarketplace } from "./store";

const roots: string[] = [];

afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

describe("onboarding validation", () => {
  it("keeps original skill labels, rejects duplicates and bad dates, and ignores a client role", () => {
    const parsed = parseCandidateDetails({
      skillRecords: [
        { label: "House Wiring", category: "Electrical", level: "advanced", years: 4 },
        { label: "house wiring", category: "Electrical", level: "beginner", years: 1 },
      ],
      experience: [{ title: "Electrician", employer: "Acme", employmentType: "full-time", start: "2024-06", end: "2024-01", current: false }],
      role: "employer",
    });
    expect(parsed.ok).toBe(false);

    const good = parseCandidateDetails({
      town: "Kisumu",
      skillRecords: [{ label: "House Wiring", category: "Electrical", level: "advanced", years: 4 }],
      experience: [{ title: "Electrician", employer: "Acme", employmentType: "full-time", start: "2020-01", end: "2024-01", current: false, responsibilities: "Installations", achievements: "" }],
      education: [{ institution: "Technical college", qualification: "Certificate", field: "Electrical", startYear: "2018", endYear: "2019", current: false }],
      preferences: { arrangement: "onsite", salaryAmount: "500", currency: "KES", salaryMode: "negotiable", employmentTypes: ["contract"] },
      role: "admin",
    });
    expect(good.ok).toBe(true);
    if (!good.ok) {
      return;
    }
    expect(good.details.skillRecords[0]?.normalized).toBe("house wiring");
    expect(good.details.skillRecords[0]?.taxonomyId).toBeNull();
    expect(good.details.visibility).toBe("public");
    expect("role" in good.details).toBe(false);
  });

  it("does not activate a candidate membership when essentials are missing", async () => {
    const root = await mkdtemp(path.join(tmpdir(), "hra-"));
    roots.push(root);
    const market = openMarketplace(root);
    const created = await market.syncClerk({ clerkId: "user_new", email: "new@example.co.ke", name: "New Person" });
    const details = emptyCandidateDetails();
    const saved = await market.publishCandidate(created!.id, {
      name: "New Person",
      headline: "Hi",
      category: "artisans",
      field: "Electricians",
      qualification: "Certificate",
      county: "Nairobi",
      years: "1",
      rateLabel: "Ksh 20+",
      bio: "Too short",
      skills: "",
      phone: "0712000111",
      email: "new@example.co.ke",
      photo: null,
      resume: null,
      details,
    });
    expect(saved.ok).toBe(false);
    expect((await market.viewer(created!.id))?.memberships).toEqual([]);
    expect(candidateEssentials({ name: "New Person", headline: "Licensed electrician", phone: "0712000111", county: "Nairobi", field: "Electricians", bio: "I install and repair domestic wiring for homes and shops.", details: { ...details, skillRecords: [{ label: "Wiring", normalized: "wiring", category: "", level: "", years: null, taxonomyId: null }] } })).toBeNull();
  });

  it("publishes a candidate profile once and keeps an existing employer membership", async () => {
    const root = await mkdtemp(path.join(tmpdir(), "hra-"));
    roots.push(root);
    const market = openMarketplace(root);
    const created = await market.register({ name: "Otieno Builders", email: "builders@example.co.ke", password: "talent-link", role: "employer" });
    if (!created.ok) {
      return;
    }
    const details = {
      ...emptyCandidateDetails(),
      skillRecords: [{ label: "Bookkeeping", normalized: "bookkeeping", category: "Finance", level: "intermediate" as const, years: 3, taxonomyId: null }],
      experience: [],
      education: [],
    };
    const saved = await market.publishCandidate(created.user.id, {
      name: "Otieno Builders",
      headline: "Employer who also wants work",
      category: "professionals",
      field: "Accountants",
      qualification: "Diploma",
      county: "Nairobi",
      years: "3",
      rateLabel: "Ksh 100+",
      bio: "I keep books for small building firms and can start next month.",
      skills: "Bookkeeping",
      phone: "0712000111",
      email: "builders@example.co.ke",
      photo: null,
      resume: null,
      details,
    });
    expect(saved.ok).toBe(true);
    const viewer = await market.viewer(created.user.id);
    expect(viewer?.memberships.sort()).toEqual(["candidate", "employer"]);
    expect(viewer?.role).toBe("candidate");
    const again = await market.publishCandidate(created.user.id, {
      name: "Otieno Builders",
      headline: "Employer who also wants work",
      category: "professionals",
      field: "Accountants",
      qualification: "Diploma",
      county: "Nairobi",
      years: "3",
      rateLabel: "Ksh 100+",
      bio: "I keep books for small building firms and can start next month.",
      skills: "Bookkeeping",
      phone: "0712000111",
      email: "builders@example.co.ke",
      photo: null,
      resume: null,
      details,
    });
    expect(again.ok).toBe(true);
    expect((await market.viewer(created.user.id))?.memberships.sort()).toEqual(["candidate", "employer"]);
    const employer = parseEmployerDetails({ website: "http://example.com" }, null);
    expect(employer.ok).toBe(false);
  });
});
