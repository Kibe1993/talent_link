import { redirect } from "next/navigation";
import { CandidateOnboarding } from "@/components/CandidateOnboarding";
import { CandidateProfileView } from "@/components/candidate-profile-view";
import { ProfileEdit } from "@/components/profile-edit";
import shell from "@/components/shell.module.css";
import { requireCandidateAsync, accessRedirect } from "@/lib/marketplace/accounts";
import { getOptionalViewer, getSupabaseUserId } from "@/lib/marketplace/queries";
import { candidatesService } from "@/lib/server/services/candidates.service";
import { candidateProfilesRepository } from "@/lib/server/repositories/candidate-profiles.repository";
import { parseCandidateDetails } from "@/lib/marketplace/onboarding";
import type { CandidateDetails } from "@/lib/marketplace/types";
import { DashboardLayout } from "@/components/shared/dashboard/DashboardLayout";
import { CANDIDATE_NAV_GROUPS, type DashboardUser } from "@/lib/dashboard-nav";

export const dynamic = "force-dynamic";

export default async function CandidateProfilePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const viewer = await getOptionalViewer();
  const access = await requireCandidateAsync(viewer);
  if (!access.ok) {
    redirect(accessRedirect("candidate", access.reason));
  }
  const params = await searchParams;
  const isEditing = (Array.isArray(params.edit) ? params.edit[0] : params.edit) === "1";

  const supabaseUserId = await getSupabaseUserId();
  let profileId: string | null = null;
  let name = viewer!.name;
  let email = viewer!.email;
  let headline = "";
  let phone = "";
  let bio = "";
  let years = 1;
  let skills: string[] = [];
  let profileStatus = "draft";
  let photoUrl: string | null = null;
  let draft: CandidateDetails | null = null;
  let field = "";
  let qualification = "";
  let availability = "";
  let rateLabel = "";
  let countyId: string | null = null;
  let industryId: string | null = null;
  let occupationId: string | null = null;
  let detailsJson = "";
  let videos: Awaited<ReturnType<typeof candidateProfilesRepository.listVideos>> = [];
  let documents: Awaited<ReturnType<typeof candidateProfilesRepository.listDocuments>> = [];

  if (supabaseUserId) {
    const [draftProfile, mergedDraft] = await Promise.all([
      candidatesService.ensureDraftProfile(supabaseUserId, {
        name: viewer!.name,
        email: viewer!.email,
      }),
      candidatesService.loadMergedDraft(supabaseUserId),
    ]);
    profileId = draftProfile.id;
    name = draftProfile.name || viewer!.name;
    email = draftProfile.email || viewer!.email;
    headline = draftProfile.headline || "";
    phone = draftProfile.phone || "";
    bio = draftProfile.bio || "";
    years = draftProfile.years || 1;
    skills = draftProfile.skills ?? [];
    profileStatus = draftProfile.profile_status ?? "draft";
    photoUrl = draftProfile.photo_cloudinary_url ?? null;
    field = draftProfile.field ?? "";
    qualification = draftProfile.qualification ?? "";
    availability = draftProfile.availability ?? "";
    rateLabel = draftProfile.rate_label ?? "";
    countyId = draftProfile.county_id ?? null;
    industryId = draftProfile.industry_id ?? null;
    occupationId = draftProfile.occupation_id ?? null;
    detailsJson = draftProfile.details ? JSON.stringify(draftProfile.details) : "";

    if (draftProfile.details) {
      const parsed = parseCandidateDetails(draftProfile.details);
      if (parsed.ok) {
        draft = parsed.details;
      }
    }
    if (!draft && mergedDraft) {
      draft = mergedDraft;
    }

    try {
      videos = await candidateProfilesRepository.listVideos(draftProfile.id);
    } catch {
      // videos load best-effort
    }
    try {
      documents = await candidateProfilesRepository.listDocuments(draftProfile.id);
    } catch {
      // documents load best-effort
    }
  }

  const dashboardUser: DashboardUser = { name, role: "candidate", avatarUrl: photoUrl ?? undefined };

  return (
    <DashboardLayout nav={CANDIDATE_NAV_GROUPS} user={dashboardUser}>
      <div className={shell.page}>
        {isEditing && profileId ? (
          <ProfileEdit
            profileId={profileId}
            name={name}
            headline={headline}
            phone={phone}
            bio={bio}
            years={years}
            skills={skills}
            field={field}
            qualification={qualification}
            availability={availability}
            rateLabel={rateLabel}
            countyId={countyId}
            industryId={industryId}
            occupationId={occupationId}
            photoUrl={photoUrl}
            detailsJson={detailsJson}
          />
        ) : isEditing && !profileId ? (
          <>
            <h1 className={shell.title}>Edit your profile</h1>
            <CandidateOnboarding
              name={name}
              email={email}
              headline={headline}
              phone={phone}
              bio={bio}
              years={years}
              profileId={profileId}
              draft={draft}
            />
          </>
        ) : (
          <>
            <h1 className={shell.title}>My Profile</h1>
            <CandidateProfileView
              profileId={profileId}
              name={name}
              email={email}
              headline={headline}
              phone={phone}
              bio={bio}
              years={years}
              skills={skills}
              profileStatus={profileStatus}
              photoUrl={photoUrl}
              details={draft}
              videos={videos}
              documents={documents}
            />
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
