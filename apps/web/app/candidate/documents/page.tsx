import { redirect } from "next/navigation";
import { FileText } from "lucide-react";
import { CandidateComing } from "@/components/candidate-coming";
import { requireCandidate } from "@/lib/marketplace/accounts";
import { getViewer } from "@/lib/marketplace/queries";

export const dynamic = "force-dynamic";

export default async function CandidateDocumentsPage() {
  const viewer = await getViewer();
  const access = requireCandidate(viewer);
  if (!access.ok) {
    redirect(access.reason === "other-account" ? "/sign-in/candidate" : "/get-started/candidate");
  }

  return (
    <CandidateComing
      title="CV and Documents"
      description="Upload and manage your CV, certificates, portfolio files, and national ID for verification."
      icon={FileText}
    />
  );
}