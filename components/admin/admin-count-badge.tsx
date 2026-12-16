import styles from "./admin-count-badge.module.css";

type AdminCountBadgeProps = {
  count: number;
};

export function AdminCountBadge({ count }: AdminCountBadgeProps) {
  if (count === 0) {
    return (
      <div className={`${styles.badge} ${styles.badgeError}`}>
        <span className={styles.label}>Admins</span>
        <span className={styles.value}>{count}</span>
        <p className={styles.helper}>No admins found — system integrity warning.</p>
      </div>
    );
  }

  if (count === 1) {
    return (
      <div className={`${styles.badge} ${styles.badgeWarning}`}>
        <span className={styles.label}>Admins</span>
        <span className={styles.value}>{count}</span>
        <p className={styles.helper}>Only one admin remains — revoking is not allowed.</p>
      </div>
    );
  }

  return (
    <div className={styles.badge}>
      <span className={styles.label}>Admins</span>
      <span className={styles.value}>{count}</span>
    </div>
  );
}