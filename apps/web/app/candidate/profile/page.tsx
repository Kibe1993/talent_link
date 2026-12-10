import { redirect } from "next/navigation";
import { CandidateOnboarding } from "@/components/CandidateOnboarding";
import shell from "@/components/shell.module.css";
import { requireCandidate, accessRedirect } from "@/lib/marketplace/accounts";
import { getOptionalViewer, ownProfile } from "@/lib/marketplace/queries";
import { DashboardShell } from "@/components/shared/DashboardShell";
import { CANDIDATE_NAV } from "@/lib/dashboard-nav";

export const dynamic = "force-dynamic";

export default async function CandidateProfilePage() {
  const viewer = await getOptionalViewer();
  const access = requireCandidate(viewer);
  if (!access.ok) {
    redirect(accessRedirect("candidate", access.reason));
  }
  const profile = await ownProfile(viewer!);
  return (
    <DashboardShell items={CANDIDATE_NAV} name={viewer!.name}>
      <div className={shell.page}>
      <h1 className={shell.title}>Edit your profile</h1>
      <CandidateOnboarding
        name={profile?.name ?? viewer!.name}
        email={profile?.email ?? viewer!.email}
        headline={profile?.headline ?? ""}
        phone={profile?.phone ?? ""}
        bio={profile?.bio ?? ""}
        years={profile?.years ?? 1}
        draft={profile?.details ?? (await (await import("@/lib/marketplace/store")).marketplace.candidateDraft(viewer!.id))}
      />
      </div>
    </DashboardShell>
  );
}
