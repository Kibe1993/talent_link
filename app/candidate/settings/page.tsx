import { redirect } from "next/navigation";
import { requireCandidateAsync, accessRedirect } from "@/lib/marketplace/accounts";
import { getOptionalViewer, getSupabaseUserId, getCandidateAvatarUrl } from "@/lib/marketplace/queries";
import { candidateProfilesRepository } from "@/lib/server/repositories/candidate-profiles.repository";
import { resolveClerkAccountUrl } from "@/lib/server/clerk";
import { readNotificationPreferences } from "@/lib/candidate-settings/types";
import { DashboardLayout } from "@/components/shared/dashboard/DashboardLayout";
import { CANDIDATE_NAV_GROUPS, type DashboardUser } from "@/lib/dashboard-nav";
import { EmptyState } from "@/components/ui/empty-state";
import { DeleteAccountButton } from "@/components/DeleteAccountButton";
import { AccountInfoSection } from "@/components/candidate-settings/account-info-section";
import { VisibilitySection } from "@/components/candidate-settings/visibility-section";
import { NotificationPreferencesSection } from "@/components/candidate-settings/notification-preferences-section";
import { SecuritySection } from "@/components/candidate-settings/security-section";
import { ProfileStatusSection } from "@/components/candidate-settings/profile-status-section";
import { DataExportSection } from "@/components/candidate-settings/data-export-section";
import shell from "@/components/shell.module.css";
import styles from "./settings.module.css";

export const dynamic = "force-dynamic";

const STALE_DAYS = 90;

function computeDaysSinceUpdate(lastUpdatedAt: Date): number {
  return Math.floor((Date.now() - lastUpdatedAt.getTime()) / (24 * 60 * 60 * 1000));
}

export default async function CandidateSettingsPage() {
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
          <h1 className={shell.title}>Settings</h1>
          <EmptyState
            title="Complete your profile first"
            description="You need to complete your profile before managing settings."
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
          <h1 className={shell.title}>Settings</h1>
          <EmptyState
            title="No profile found"
            description="Complete your profile to start managing settings."
            action={{ label: "Complete profile", href: "/candidate/profile" }}
          />
        </div>
      </DashboardLayout>
    );
  }

  const daysSinceUpdate = computeDaysSinceUpdate(profile.last_updated_at);
  const isStale = daysSinceUpdate > STALE_DAYS;
  const visibility = profile.visibility === "visible" ? "visible" : "hidden";
  const verificationStatus = (profile.verification_status === "verified" || profile.verification_status === "pending" || profile.verification_status === "rejected" || profile.verification_status === "unverified")
    ? profile.verification_status
    : "unverified";
  const dashboardUserWithStatus: DashboardUser = { ...dashboardUser, verificationStatus };

  const clerkAccountUrl = await resolveClerkAccountUrl();
  const preferences = readNotificationPreferences(profile.details);

  return (
    <DashboardLayout nav={CANDIDATE_NAV_GROUPS} user={dashboardUserWithStatus}>
      <div className={shell.page}>
        <h1 className={shell.title}>Settings</h1>
        <p className={shell.lead}>
          Manage your account information, visibility, notifications, and security preferences.
        </p>

        <AccountInfoSection
          name={profile.name}
          email={profile.email}
          phone={profile.phone}
        />

        <VisibilitySection
          currentVisibility={visibility}
          profileStatus={profile.profile_status}
          daysSinceUpdate={daysSinceUpdate}
          isStale={isStale}
        />

        <NotificationPreferencesSection preferences={preferences} />

        <SecuritySection clerkAccountUrl={clerkAccountUrl} />

        <ProfileStatusSection
          profileStatus={profile.profile_status}
          profileCompletion={profile.profile_completion}
          verificationStatus={verificationStatus}
          isStale={isStale}
          daysSinceUpdate={daysSinceUpdate}
        />

        <DataExportSection />

        <section className={styles.dangerZone}>
          <h2 className={styles.dangerTitle}>Danger Zone</h2>
          <p className={styles.dangerText}>
            Permanently delete your account and all associated data. This action cannot be undone.
            All your profile, documents, videos, applications, and messages will be permanently removed.
          </p>
          <DeleteAccountButton />
        </section>
      </div>
    </DashboardLayout>
  );
}