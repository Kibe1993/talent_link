import { redirect } from "next/navigation";
import { EyeOff } from "lucide-react";
import { CandidateComing } from "@/components/candidate-coming";
import { requireCandidate, accessRedirect } from "@/lib/marketplace/accounts";
import { getOptionalViewer } from "@/lib/marketplace/queries";
import { DashboardShell } from "@/components/shared/DashboardShell";
import { CANDIDATE_NAV } from "@/lib/dashboard-nav";

export const dynamic = "force-dynamic";

export default async function CandidateVisibilityPage() {
  const viewer = await getOptionalViewer();
  const access = requireCandidate(viewer);
  if (!access.ok) {
    redirect(accessRedirect("candidate", access.reason));
  }

  return (
    <DashboardShell items={CANDIDATE_NAV} name={viewer!.name}>
      <CandidateComing
        title="Profile Visibility"
        description="Control whether your profile appears in employer search results. Profiles not updated for three months are automatically hidden."
        icon={EyeOff}
      />
    </DashboardShell>
  );
}