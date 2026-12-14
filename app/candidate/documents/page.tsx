import { redirect } from "next/navigation";
import { FileText } from "lucide-react";
import { requireCandidateAsync, accessRedirect } from "@/lib/marketplace/accounts";
import { getOptionalViewer, getSupabaseUserId, getCandidateAvatarUrl } from "@/lib/marketplace/queries";
import { candidatesService } from "@/lib/server/services/candidates.service";
import { candidateProfilesRepository } from "@/lib/server/repositories/candidate-profiles.repository";
import { DashboardLayout } from "@/components/shared/dashboard/DashboardLayout";
import { CANDIDATE_NAV_GROUPS, type DashboardUser } from "@/lib/dashboard-nav";
import { EmptyState } from "@/components/ui/empty-state";
import { DocumentGallery } from "@/components/ui/document-gallery";
import shell from "@/components/shell.module.css";

export const dynamic = "force-dynamic";

export default async function CandidateDocumentsPage() {
  const viewer = await getOptionalViewer();
  const access = await requireCandidateAsync(viewer);
  if (!access.ok) {
    redirect(accessRedirect("candidate", access.reason));
  }

  const supabaseUserId = await getSupabaseUserId();
  const avatarUrl = await getCandidateAvatarUrl();
  const dashboardUser: DashboardUser = { name: viewer!.name, role: "candidate", avatarUrl: avatarUrl ?? undefined };

  if (!supabaseUserId) {
    return (
      <DashboardLayout nav={CANDIDATE_NAV_GROUPS} user={dashboardUser}>
        <div className={shell.page}>
          <h1 className={shell.title}>CV and Documents</h1>
          <EmptyState
            title="Complete your profile first"
            description="You need to complete your profile before uploading documents."
            action={{ label: "Complete profile", href: "/candidate/profile" }}
          />
        </div>
      </DashboardLayout>
    );
  }

  const profile = await candidatesService.ensureDraftProfile(supabaseUserId, {
    name: viewer!.name,
    email: viewer!.email,
  });

  const verificationStatus = (profile.verification_status === "verified" || profile.verification_status === "pending" || profile.verification_status === "rejected" || profile.verification_status === "unverified")
    ? profile.verification_status
    : "unverified";
  const dashboardUserWithStatus: DashboardUser = { ...dashboardUser, verificationStatus };

  let documents: Awaited<ReturnType<typeof candidateProfilesRepository.listDocuments>> = [];
  try {
    documents = await candidateProfilesRepository.listDocuments(profile.id);
  } catch {
    // best-effort load
  }

  return (
    <DashboardLayout nav={CANDIDATE_NAV_GROUPS} user={dashboardUserWithStatus}>
      <div className={shell.page}>
        <h1 className={shell.title}>CV and Documents</h1>
        <p className={shell.lead}>
          Upload and manage your CV, certificates, portfolio files, and national ID for verification.
        </p>
        {documents.length === 0 ? (
          <EmptyState
            title="No documents uploaded yet"
            description="Upload your CV, certificates, portfolio, or national ID to support your profile."
            action={{ label: "Upload documents", href: "/candidate/profile?edit=1" }}
            icon={<FileText size={32} aria-hidden="true" />}
          />
        ) : (
          <DocumentGallery documents={documents} profileId={profile.id} />
        )}
      </div>
    </DashboardLayout>
  );
}