import { redirect } from "next/navigation";
import { Video } from "lucide-react";
import { requireCandidateAsync, accessRedirect } from "@/lib/marketplace/accounts";
import { getOptionalViewer, getSupabaseUserId, getCandidateAvatarUrl } from "@/lib/marketplace/queries";
import { candidatesService } from "@/lib/server/services/candidates.service";
import { candidateVideosService } from "@/lib/server/services/candidate-videos.service";
import { DashboardLayout } from "@/components/shared/dashboard/DashboardLayout";
import { CANDIDATE_NAV_GROUPS, type DashboardUser } from "@/lib/dashboard-nav";
import { EmptyState } from "@/components/ui/empty-state";
import { VideoGallery } from "@/components/ui/video-gallery";
import shell from "@/components/shell.module.css";

export const dynamic = "force-dynamic";

export default async function CandidateVideosPage() {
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
          <h1 className={shell.title}>Video Introduction</h1>
          <EmptyState
            title="Complete your profile first"
            description="You need to complete your profile before uploading video introductions."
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

  let videos: Awaited<ReturnType<typeof candidateVideosService.listVideos>> = [];
  try {
    videos = await candidateVideosService.listVideos(supabaseUserId, profile.id);
  } catch {
    // best-effort load
  }

  return (
    <DashboardLayout nav={CANDIDATE_NAV_GROUPS} user={dashboardUserWithStatus}>
      <div className={shell.page}>
        <h1 className={shell.title}>Video Introduction</h1>
        <p className={shell.lead}>
          Record a general video introduction or guided video responses to showcase your personality and communication skills.
        </p>
        {videos.length === 0 ? (
          <EmptyState
            title="No videos uploaded yet"
            description="Upload a general introduction video or guided responses to showcase your personality."
            action={{ label: "Upload a video", href: "/candidate/profile?edit=1" }}
            icon={<Video size={32} aria-hidden="true" />}
          />
        ) : (
          <VideoGallery videos={videos} profileId={profile.id} />
        )}
      </div>
    </DashboardLayout>
  );
}