import { redirect } from "next/navigation";
import { EyeOff } from "lucide-react";
import { requireCandidateAsync, accessRedirect } from "@/lib/marketplace/accounts";
import { getOptionalViewer, getSupabaseUserId, getCandidateAvatarUrl } from "@/lib/marketplace/queries";
import { candidateProfilesRepository } from "@/lib/server/repositories/candidate-profiles.repository";
import { DashboardLayout } from "@/components/shared/dashboard/DashboardLayout";
import { CANDIDATE_NAV_GROUPS, type DashboardUser } from "@/lib/dashboard-nav";
import { EmptyState } from "@/components/ui/empty-state";
import { Card } from "@/components/ui/card";
import { VisibilityToggle } from "@/components/ui/visibility-toggle";
import shell from "@/components/shell.module.css";

export const dynamic = "force-dynamic";

const STALE_DAYS = 90;

export default async function CandidateVisibilityPage() {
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
          <h1 className={shell.title}>Profile Visibility</h1>
          <EmptyState
            title="Complete your profile first"
            description="You need to complete your profile before managing visibility."
            action={{ label: "Complete profile", href: "/candidate/profile" }}
          />
        </div>
      </DashboardLayout>
    );
  }

  const profile = await candidateProfilesRepository.findByUserId(supabaseUserId);

  if (!profile) {
    return (
      <DashboardLayout nav={CANDIDATE_NAV_GROUPS} user={dashboardUser}>
        <div className={shell.page}>
          <h1 className={shell.title}>Profile Visibility</h1>
          <EmptyState
            title="No profile found"
            description="Complete your profile to start managing visibility."
            action={{ label: "Complete profile", href: "/candidate/profile" }}
          />
        </div>
      </DashboardLayout>
    );
  }

  const visibility = profile.visibility === "visible" ? "visible" : "hidden";
  const daysSinceUpdate = Math.floor((Date.now() - profile.last_updated_at.getTime()) / (24 * 60 * 60 * 1000));
  const isStale = daysSinceUpdate > STALE_DAYS;

  const verificationStatus = (profile.verification_status === "verified" || profile.verification_status === "pending" || profile.verification_status === "rejected" || profile.verification_status === "unverified")
    ? profile.verification_status
    : "unverified";
  const dashboardUserWithStatus: DashboardUser = { ...dashboardUser, verificationStatus };

  return (
    <DashboardLayout nav={CANDIDATE_NAV_GROUPS} user={dashboardUserWithStatus}>
      <div className={shell.page}>
        <h1 className={shell.title}>Profile Visibility</h1>
        <p className={shell.lead}>
          Control whether your profile appears in employer search results. Profiles not updated for three months are automatically hidden.
        </p>
        <Card>
          <VisibilityToggle
            currentVisibility={visibility}
            profileStatus={profile.profile_status}
            daysSinceUpdate={daysSinceUpdate}
            isStale={isStale}
          />
        </Card>
      </div>
    </DashboardLayout>
  );
}