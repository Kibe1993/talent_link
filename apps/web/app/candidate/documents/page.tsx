import { redirect } from "next/navigation";
import { FileText } from "lucide-react";
import { CandidateComing } from "@/components/candidate-coming";
import { requireCandidate, accessRedirect } from "@/lib/marketplace/accounts";
import { getOptionalViewer } from "@/lib/marketplace/queries";
import { DashboardShell } from "@/components/shared/DashboardShell";
import { CANDIDATE_NAV } from "@/lib/dashboard-nav";

export const dynamic = "force-dynamic";

export default async function CandidateDocumentsPage() {
  const viewer = await getOptionalViewer();
  const access = requireCandidate(viewer);
  if (!access.ok) {
    redirect(accessRedirect("candidate", access.reason));
  }

  return (
    <DashboardShell items={CANDIDATE_NAV} name={viewer!.name}>
      <CandidateComing
        title="CV and Documents"
        description="Upload and manage your CV, certificates, portfolio files, and national ID for verification."
        icon={FileText}
      />
    </DashboardShell>
  );
}