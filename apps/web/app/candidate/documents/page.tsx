import { redirect } from "next/navigation";
import { FileText } from "lucide-react";
import { CandidateComing } from "@/components/candidate-coming";
import { requireCandidate, accessRedirect } from "@/lib/marketplace/accounts";
import { getOptionalViewer } from "@/lib/marketplace/queries";
import { DashboardLayout } from "@/components/shared/dashboard/DashboardLayout";
import { CANDIDATE_NAV_GROUPS, type DashboardUser } from "@/lib/dashboard-nav";

export const dynamic = "force-dynamic";

export default async function CandidateDocumentsPage() {
  const viewer = await getOptionalViewer();
  const access = requireCandidate(viewer);
  if (!access.ok) {
    redirect(accessRedirect("candidate", access.reason));
  }

  const dashboardUser: DashboardUser = { name: viewer!.name, role: "candidate" };
  return (
    <DashboardLayout nav={CANDIDATE_NAV_GROUPS} user={dashboardUser}>
      <CandidateComing
        title="CV and Documents"
        description="Upload and manage your CV, certificates, portfolio files, and national ID for verification."
        icon={FileText}
      />
    </DashboardLayout>
  );
}