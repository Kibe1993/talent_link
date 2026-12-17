import shell from "@/components/shell.module.css";
import { getOptionalViewer, getSupabaseUserId } from "@/lib/marketplace/queries";
import { marketplace } from "@/lib/marketplace/store";
import { employerProfilesRepository } from "@/lib/server/repositories/employer-profiles.repository";
import { DeleteAccountButton } from "@/components/DeleteAccountButton";
import styles from "@/app/employer/settings/settings.module.css";

type Viewer = NonNullable<Awaited<ReturnType<typeof getOptionalViewer>>>;

export async function EmployerSettingsPanel({ viewer }: { viewer: Viewer }) {
  const supabaseUserId = await getSupabaseUserId();
  const [profile, supabaseProfile] = await Promise.all([
    marketplace.employerProfile(viewer.id),
    supabaseUserId ? employerProfilesRepository.findByUserId(supabaseUserId) : null,
  ]);

  return (
    <div className={shell.page}>
      <h1 className={shell.title}>Settings</h1>
      <p className={shell.lead}>Manage your account preferences and configuration.</p>

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>Account information</h2>
        <dl className={styles.dl}>
          <div className={styles.dlRow}>
            <dt>Name</dt>
            <dd>{viewer.name}</dd>
          </div>
          <div className={styles.dlRow}>
            <dt>Email</dt>
            <dd>{viewer.email}</dd>
          </div>
          <div className={styles.dlRow}>
            <dt>Role</dt>
            <dd>Employer</dd>
          </div>
          <div className={styles.dlRow}>
            <dt>Memberships</dt>
            <dd>{viewer.memberships.join(", ") || "None"}</dd>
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
            <dd>{viewer.plan ?? "No active plan"}</dd>
          </div>
          <div className={styles.dlRow}>
            <dt>Status</dt>
            <dd>{viewer.subscribed ? "Active" : "Inactive"}</dd>
          </div>
          <div className={styles.dlRow}>
            <dt>Expires</dt>
            <dd>{viewer.subscriptionExpiresAt ? viewer.subscriptionExpiresAt.slice(0, 10) : "N/A"}</dd>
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
  );
}