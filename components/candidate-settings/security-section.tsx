import { Shield } from "lucide-react";
import styles from "./sections.module.css";

export type SecuritySectionProps = {
  clerkAccountUrl: string | null;
};

export function SecuritySection({ clerkAccountUrl }: SecuritySectionProps) {
  return (
    <section className={styles.section}>
      <h2 className={styles.sectionTitle}>Security</h2>
      <p className={styles.sectionDescription}>
        Manage your password, two-factor authentication, and active sessions through Clerk.
      </p>

      {clerkAccountUrl ? (
        <a href={clerkAccountUrl} className={styles.securityLink} target="_blank" rel="noopener noreferrer">
          <Shield size={16} aria-hidden="true" />
          Manage account security
        </a>
      ) : (
        <p className={styles.unavailableNotice}>
          Account security management is currently unavailable.
        </p>
      )}
    </section>
  );
}