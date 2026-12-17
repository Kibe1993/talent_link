import shell from "@/components/shell.module.css";
import { getSupabaseUserId, getOptionalViewer } from "@/lib/marketplace/queries";
import { candidateProfilesRepository } from "@/lib/server/repositories/candidate-profiles.repository";
import { resolveClerkAccountUrl } from "@/lib/server/clerk";
import { readNotificationPreferences } from "@/lib/candidate-settings/types";
import { EmptyState } from "@/components/ui/empty-state";
import { DeleteAccountButton } from "@/components/DeleteAccountButton";
import { AccountInfoSection } from "@/components/candidate-settings/account-info-section";
import { VisibilitySection } from "@/components/candidate-settings/visibility-section";
import { NotificationPreferencesSection } from "@/components/candidate-settings/notification-preferences-section";
import { SecuritySection } from "@/components/candidate-settings/security-section";
import { ProfileStatusSection } from "@/components/candidate-settings/profile-status-section";
import { DataExportSection } from "@/components/candidate-settings/data-export-section";
import styles from "@/app/candidate/settings/settings.module.css";

type Viewer = NonNullable<Awaited<ReturnType<typeof getOptionalViewer>>>;

const STALE_DAYS = 90;

function computeDaysSinceUpdate(lastUpdatedAt: Date): number {
  return Math.floor((Date.now() - lastUpdatedAt.getTime()) / (24 * 60 * 60 * 1000));
}

export async function CandidateSettingsPanel({ viewer }: { viewer: Viewer }) {
  const supabaseUserId = await getSupabaseUserId();

  if (!supabaseUserId) {
    return (
      <div className={shell.page}>
        <h1 className={shell.title}>Settings</h1>
        <EmptyState
          title="Complete your profile first"
          description="You need to complete your profile before managing settings."
          action={{ label: "Complete profile", href: "/profile?modal=edit&edit=1" }}
        />
      </div>
    );
  }

  const profile = await candidateProfilesRepository.findByUserId(supabaseUserId);

  if (!profile) {
    return (
      <div className={shell.page}>
        <h1 className={shell.title}>Settings</h1>
        <EmptyState
          title="No profile found"
          description="Complete your profile to start managing settings."
          action={{ label: "Complete profile", href: "/profile?modal=edit&edit=1" }}
        />
      </div>
    );
  }

  const daysSinceUpdate = computeDaysSinceUpdate(profile.last_updated_at);
  const isStale = daysSinceUpdate > STALE_DAYS;
  const visibility = profile.visibility === "visible" ? "visible" : "hidden";
  const verificationStatus = (profile.verification_status === "verified" || profile.verification_status === "pending" || profile.verification_status === "rejected" || profile.verification_status === "unverified")
    ? profile.verification_status
    : "unverified";

  const clerkAccountUrl = await resolveClerkAccountUrl();
  const preferences = readNotificationPreferences(profile.details);

  return (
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
  );
}