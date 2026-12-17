import { notFound, redirect } from "next/navigation";
import { isAccount } from "@/lib/marketplace/accounts";
import { getOptionalViewer, getSupabaseUserId, ownProfile } from "@/lib/marketplace/queries";
import { EmployerOnboarding } from "@/components/EmployerOnboarding";
import { CandidateOnboarding } from "@/components/CandidateOnboarding";
import { candidatesService } from "@/lib/server/services/candidates.service";
import { marketplace } from "@/lib/marketplace/store";
import shell from "@/components/shell.module.css";
import type { CandidateDetails, EmployerDetails } from "@/lib/marketplace/types";

export const dynamic = "force-dynamic";

export default async function StartAccountPage({ params }: { params: Promise<{ account: string }> }) {
  const accountValue = (await params).account;
  if (!isAccount(accountValue)) {
    notFound();
  }

  const viewer = await getOptionalViewer();
  if (!viewer) {
    redirect("/sign-in");
  }

  if (accountValue === "employer") {
    const profile = await marketplace.employerProfile(viewer.id);
    return (
      <div className={shell.page}>
        <h1 className={shell.title}>Complete your company profile</h1>
        <p className={shell.lead}>Tell us about your company to start hiring talent.</p>
        <div className={shell.panel}>
          <EmployerOnboarding
            organization={profile?.organization ?? ""}
            county={profile?.county ?? ""}
            about={profile?.about ?? ""}
            details={(profile?.details as EmployerDetails | null) ?? null}
            userId={viewer.id}
          />
        </div>
      </div>
    );
  }

  const profile = await ownProfile(viewer);
  let profileId: string | null = null;
  let draft: CandidateDetails | null = profile?.details ?? null;
  const supabaseUserId = await getSupabaseUserId();
  if (supabaseUserId) {
    const [draftProfile, mergedDraft] = await Promise.all([
      candidatesService.ensureDraftProfile(supabaseUserId, {
        name: viewer.name,
        email: viewer.email,
        headline: profile?.headline ?? "",
        phone: profile?.phone ?? "",
        bio: profile?.bio ?? "",
      }),
      candidatesService.loadMergedDraft(supabaseUserId),
    ]);
    profileId = draftProfile.id;
    if (mergedDraft) {
      draft = mergedDraft;
    }
  }

  return (
    <div className={shell.page}>
      <h1 className={shell.title}>Complete your profile</h1>
      <p className={shell.lead}>Build your professional profile to start getting hired.</p>
      <div className={shell.panel}>
        <CandidateOnboarding
          name={viewer.name}
          email={viewer.email}
          headline={profile?.headline ?? ""}
          phone={profile?.phone ?? ""}
          bio={profile?.bio ?? ""}
          years={profile?.years ?? 1}
          profileId={profileId}
          draft={draft}
        />
      </div>
    </div>
  );
}
