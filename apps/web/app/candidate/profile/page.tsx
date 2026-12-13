import { redirect } from "next/navigation";
import { CandidateOnboarding } from "@/components/CandidateOnboarding";
import shell from "@/components/shell.module.css";
import { requireCandidate, accessRedirect } from "@/lib/marketplace/accounts";
import { getOptionalViewer, ownProfile } from "@/lib/marketplace/queries";
import { DashboardLayout } from "@/components/shared/dashboard/DashboardLayout";
import { CANDIDATE_NAV_GROUPS, type DashboardUser } from "@/lib/dashboard-nav";

export const dynamic = "force-dynamic";

export default async function CandidateProfilePage() {
  const viewer = await getOptionalViewer();
  const access = requireCandidate(viewer);
  if (!access.ok) {
    redirect(accessRedirect("candidate", access.reason));
  }
  const profile = await ownProfile(viewer!);
  const dashboardUser: DashboardUser = { name: viewer!.name, role: "candidate" };
  return (
    <DashboardLayout nav={CANDIDATE_NAV_GROUPS} user={dashboardUser}>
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
    </DashboardLayout>
  );
}
