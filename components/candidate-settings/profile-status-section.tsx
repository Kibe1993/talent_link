import { VerificationBadge } from "@/components/shared/dashboard/VerificationBadge";
import type { VerificationStatus } from "@/lib/dashboard-nav";
import styles from "./sections.module.css";

export type ProfileStatusSectionProps = {
  profileStatus: string;
  profileCompletion: number;
  verificationStatus: VerificationStatus;
  isStale: boolean;
  daysSinceUpdate: number;
};

const STATUS_LABELS: Record<string, string> = {
  draft: "Draft",
  published: "Published",
  "pending-verification": "Pending verification",
  rejected: "Rejected",
  deleted: "Deleted",
};

export function ProfileStatusSection({
  profileStatus,
  profileCompletion,
  verificationStatus,
  isStale,
  daysSinceUpdate,
}: ProfileStatusSectionProps) {
  const statusLabel = STATUS_LABELS[profileStatus] ?? profileStatus;

  return (
    <section className={styles.section}>
      <h2 className={styles.sectionTitle}>Profile status &amp; completion</h2>

      <dl className={styles.statusRow}>
        <dt>Status</dt>
        <dd>{statusLabel}</dd>
        <dt>Verification</dt>
        <dd><VerificationBadge status={verificationStatus} /></dd>
        <dt>Completion</dt>
        <dd>{profileCompletion}%</dd>
      </dl>

      <div className={styles.completionBar}>
        <div className={styles.completionFill} style={{ width: `${profileCompletion}%` }} />
      </div>

      {isStale ? (
        <div className={styles.staleNotice}>
          Your profile has not been updated for {daysSinceUpdate} days and is hidden from employer search.
          <a href="/candidate/profile?edit=1" className={styles.editLink}> Update your profile</a>
          {" "}to make it visible again.
        </div>
      ) : null}

      <a href="/candidate/profile" className={styles.editLink}>Edit profile</a>
    </section>
  );
}