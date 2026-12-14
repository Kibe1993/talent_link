import type { VerificationStatus } from "@/lib/dashboard-nav";
import styles from "./VerificationBadge.module.css";

export function VerificationBadge({ status }: { status?: VerificationStatus }) {
  if (status === "verified" || status === "approved") {
    return <span className={`${styles.badge} ${styles.approved}`}>Verified</span>;
  }
  if (status === "pending") {
    return <span className={`${styles.badge} ${styles.pending}`}>Verification pending</span>;
  }
  if (status === "rejected") {
    return <span className={`${styles.badge} ${styles.rejected}`}>Verification rejected</span>;
  }
  return <span className={`${styles.badge} ${styles.neutral}`}>Not verified</span>;
}