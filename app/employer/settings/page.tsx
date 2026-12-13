import { redirect } from "next/navigation";
import { requireEmployer, accessRedirect } from "@/lib/marketplace/accounts";
import { getOptionalViewer, getSupabaseUserId } from "@/lib/marketplace/queries";
import { marketplace } from "@/lib/marketplace/store";
import { employerProfilesRepository } from "@/lib/server/repositories/employer-profiles.repository";
import { DashboardLayout } from "@/components/shared/dashboard/DashboardLayout";
import { EMPLOYER_NAV_GROUPS, type DashboardUser } from "@/lib/dashboard-nav";
import { DeleteAccountButton } from "@/components/DeleteAccountButton";
import shell from "@/components/shell.module.css";
import styles from "./settings.module.css";

export const dynamic = "force-dynamic";

export default async function EmployerSettingsPage() {
  const viewer = await getOptionalViewer();
  const access = requireEmployer(viewer);
  if (!access.ok) {
    redirect(accessRedirect("employer", access.reason));
  }

  const supabaseUserId = await getSupabaseUserId();
  const [profile, supabaseProfile] = await Promise.all([
    marketplace.employerProfile(viewer!.id),
    supabaseUserId ? employerProfilesRepository.findByUserId(supabaseUserId) : null,
  ]);
  const logoUrl = supabaseProfile?.logo_cloudinary_url ?? (profile?.details?.logoFile ? `/media/logos/${viewer!.id}` : undefined);
  const dashboardUser: DashboardUser = {
    name: profile?.organization ?? viewer!.name,
    role: "employer",
    avatarUrl: logoUrl,
  };

  return (
    <DashboardLayout nav={EMPLOYER_NAV_GROUPS} user={dashboardUser}>
      <div className={shell.page}>
        <h1 className={shell.title}>Settings</h1>
        <p className={shell.lead}>Manage your account preferences and configuration.</p>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Account information</h2>
          <dl className={styles.dl}>
            <div className={styles.dlRow}>
              <dt>Name</dt>
              <dd>{viewer!.name}</dd>
            </div>
            <div className={styles.dlRow}>
              <dt>Email</dt>
              <dd>{viewer!.email}</dd>
            </div>
            <div className={styles.dlRow}>
              <dt>Role</dt>
              <dd>Employer</dd>
            </div>
            <div className={styles.dlRow}>
              <dt>Memberships</dt>
              <dd>{viewer!.memberships.join(", ") || "None"}</dd>
            </div>
          </dl>
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Company information</h2>
          <dl className={styles.dl}>
            <div className={styles.dlRow}>
              <dt>Organization</dt>
              <dd>{profile?.organization ?? "Not set"}</dd>
            </div>
            <div className={styles.dlRow}>
              <dt>County</dt>
              <dd>{profile?.county ?? "Not set"}</dd>
            </div>
            <div className={styles.dlRow}>
              <dt>Industry</dt>
              <dd>{profile?.details?.industry ?? "Not set"}</dd>
            </div>
            <div className={styles.dlRow}>
              <dt>Company size</dt>
              <dd>{profile?.details?.companySize ?? "Not set"}</dd>
            </div>
          </dl>
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Subscription</h2>
          <dl className={styles.dl}>
            <div className={styles.dlRow}>
              <dt>Plan</dt>
              <dd>{viewer!.plan ?? "No active plan"}</dd>
            </div>
            <div className={styles.dlRow}>
              <dt>Status</dt>
              <dd>{viewer!.subscribed ? "Active" : "Inactive"}</dd>
            </div>
            <div className={styles.dlRow}>
              <dt>Expires</dt>
              <dd>{viewer!.subscriptionExpiresAt ? viewer!.subscriptionExpiresAt.slice(0, 10) : "N/A"}</dd>
            </div>
          </dl>
        </section>

        <section className={styles.dangerZone}>
          <h2 className={styles.dangerTitle}>Danger Zone</h2>
          <p className={styles.dangerText}>
            Permanently delete your account and all associated data. This action cannot be undone.
            All your company profile, job listings, saved candidates, and messages will be permanently removed.
          </p>
          <DeleteAccountButton />
        </section>
      </div>
    </DashboardLayout>
  );
}