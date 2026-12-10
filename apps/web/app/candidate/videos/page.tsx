import { redirect } from "next/navigation";
import { Video } from "lucide-react";
import { CandidateComing } from "@/components/candidate-coming";
import { requireCandidate, accessRedirect } from "@/lib/marketplace/accounts";
import { getOptionalViewer } from "@/lib/marketplace/queries";
import { DashboardShell } from "@/components/shared/DashboardShell";
import { CANDIDATE_NAV } from "@/lib/dashboard-nav";

export const dynamic = "force-dynamic";

export default async function CandidateVideosPage() {
  const viewer = await getOptionalViewer();
  const access = requireCandidate(viewer);
  if (!access.ok) {
    redirect(accessRedirect("candidate", access.reason));
  }

  return (
    <DashboardShell items={CANDIDATE_NAV} name={viewer!.name}>
      <CandidateComing
        title="Video Introduction"
        description="Record a general video introduction or guided video responses to showcase your personality and communication skills."
        icon={Video}
      />
    </DashboardShell>
  );
}