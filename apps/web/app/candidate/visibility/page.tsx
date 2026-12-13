import { redirect } from "next/navigation";
import { EyeOff } from "lucide-react";
import { CandidateComing } from "@/components/candidate-coming";
import { requireCandidate, accessRedirect } from "@/lib/marketplace/accounts";
import { getOptionalViewer } from "@/lib/marketplace/queries";
import { DashboardLayout } from "@/components/shared/dashboard/DashboardLayout";
import { CANDIDATE_NAV_GROUPS, type DashboardUser } from "@/lib/dashboard-nav";

export const dynamic = "force-dynamic";

export default async function CandidateVisibilityPage() {
  const viewer = await getOptionalViewer();
  const access = requireCandidate(viewer);
  if (!access.ok) {
    redirect(accessRedirect("candidate", access.reason));
  }

  const dashboardUser: DashboardUser = { name: viewer!.name, role: "candidate" };
  return (
    <DashboardLayout nav={CANDIDATE_NAV_GROUPS} user={dashboardUser}>
      <CandidateComing
        title="Profile Visibility"
        description="Control whether your profile appears in employer search results. Profiles not updated for three months are automatically hidden."
        icon={EyeOff}
      />
    </DashboardLayout>
  );
}