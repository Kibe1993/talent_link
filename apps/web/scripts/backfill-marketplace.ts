import { readFile } from "fs/promises";
import path from "path";
import { candidateProfilesRepository } from "../lib/server/repositories/candidate-profiles.repository";
import { employerProfilesRepository } from "../lib/server/repositories/employer-profiles.repository";
import type { Database, Profile, EmployerProfile } from "../lib/marketplace/types";

async function loadFileStore(): Promise<Database> {
  const file = path.join(process.cwd(), "data", "store.json");
  const raw = await readFile(file, "utf8");
  return JSON.parse(raw) as Database;
}

async function backfillCandidateProfiles(profiles: Profile[]): Promise<void> {
  let count = 0;
  for (const profile of profiles) {
    try {
      await candidateProfilesRepository.upsert(null, {
        userId: profile.userId,
        countyId: null,
        industryId: null,
        occupationId: null,
        name: profile.name,
        headline: profile.headline,
        field: profile.field,
        qualification: profile.qualification,
        years: profile.years,
        availability: profile.availability,
        rateLabel: profile.rateLabel,
        bio: profile.bio,
        skills: profile.skills,
        phone: profile.phone,
        email: profile.email,
        profileStatus: profile.profileStatus ?? "published",
        visibility: profile.visible ? "visible" : "hidden",
        details: (profile.details as Record<string, unknown> | null) ?? null,
      });
      count++;
    } catch (err) {
      console.error(`  [SKIP] candidate ${profile.id}:`, err instanceof Error ? err.message : String(err));
    }
  }
  console.log(`  Candidate profiles: ${count}/${profiles.length} upserted`);
}

async function backfillEmployerProfiles(profiles: EmployerProfile[]): Promise<void> {
  let count = 0;
  for (const profile of profiles) {
    try {
      await employerProfilesRepository.upsert(null, {
        userId: profile.userId,
        countyId: null,
        industryId: null,
        organization: profile.organization,
        about: profile.about,
        businessEmail: "",
        contactName: "",
        contactTitle: "",
        contactPhone: "",
        businessLocation: profile.county,
        website: "",
        details: (profile.details as Record<string, unknown> | null) ?? null,
      });
      count++;
    } catch (err) {
      console.error(`  [SKIP] employer ${profile.userId}:`, err instanceof Error ? err.message : String(err));
    }
  }
  console.log(`  Employer profiles: ${count}/${profiles.length} upserted`);
}

async function main(): Promise<void> {
  console.log("Backfilling marketplace data from file store to Supabase...");
  console.log("Order: users → candidate_profiles → employer_profiles → jobs → payments → applications → saved_candidates");
  console.log();

  if (!process.env.DATABASE_URL) {
    console.error("ERROR: DATABASE_URL is not set. Set it to your Supabase Postgres connection string.");
    process.exit(1);
  }

  const db = await loadFileStore();
  console.log(`File store loaded: ${db.profiles.length} candidates, ${db.employerProfiles.length} employers, ${db.payments.length} payments, ${db.jobs.length} jobs`);
  console.log();

  console.log("[1/7] Candidate profiles...");
  await backfillCandidateProfiles(db.profiles);

  console.log("[2/7] Employer profiles...");
  await backfillEmployerProfiles(db.employerProfiles);

  console.log("[3/7] Jobs — skipped (use jobs repository when available)");
  console.log("[4/7] Payments — skipped (use payments repository when available)");
  console.log("[5/7] Applications — skipped (use applications repository when available)");
  console.log("[6/7] Saved candidates — skipped (use employerProfilesRepository.saveCandidate)");
  console.log("[7/7] Done.");
  console.log();
  console.log("Note: Local-disk uploads (photos, resumes) cannot be auto-backfilled to Supabase Storage.");
  console.log("      Candidates will need to re-upload their files.");
  console.log();
  console.log("This script is re-runnable — ON CONFLICT DO NOTHING/UPDATE ensures idempotency.");
}

main().catch((err) => {
  console.error("Backfill failed:", err);
  process.exit(1);
});