import { FileText } from "lucide-react";
import shell from "@/components/shell.module.css";
import { getSupabaseUserId, getOptionalViewer } from "@/lib/marketplace/queries";
import { candidatesService } from "@/lib/server/services/candidates.service";
import { candidateProfilesRepository } from "@/lib/server/repositories/candidate-profiles.repository";
import { EmptyState } from "@/components/ui/empty-state";
import { DocumentGallery } from "@/components/ui/document-gallery";

type Viewer = NonNullable<Awaited<ReturnType<typeof getOptionalViewer>>>;

export async function CandidateDocumentsPanel({ viewer }: { viewer: Viewer }) {
  const supabaseUserId = await getSupabaseUserId();

  if (!supabaseUserId) {
    return (
      <div className={shell.page}>
        <h1 className={shell.title}>CV and Documents</h1>
        <EmptyState
          title="Complete your profile first"
          description="You need to complete your profile before uploading documents."
          action={{ label: "Complete profile", href: "/profile?modal=edit&edit=1" }}
        />
      </div>
    );
  }

  const profile = await candidatesService.ensureDraftProfile(supabaseUserId, {
    name: viewer.name,
    email: viewer.email,
  });

  let documents: Awaited<ReturnType<typeof candidateProfilesRepository.listDocuments>> = [];
  try {
    documents = (await candidateProfilesRepository.listDocuments(profile.id))
      .filter((d) => d.kind !== "photo");
  } catch {
    // best-effort load
  }

  return (
    <div className={shell.page}>
      <h1 className={shell.title}>CV and Documents</h1>
      <p className={shell.lead}>
        Upload and manage your CV, certificates, portfolio files, and national ID for verification.
      </p>
      {documents.length === 0 ? (
        <EmptyState
          title="No documents uploaded yet"
          description="Upload your CV, certificates, portfolio, or national ID to support your profile."
          action={{ label: "Upload documents", href: "/profile?modal=edit&edit=1" }}
          icon={<FileText size={32} aria-hidden="true" />}
        />
      ) : (
        <DocumentGallery documents={documents} profileId={profile.id} />
      )}
    </div>
  );
}