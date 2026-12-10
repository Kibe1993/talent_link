import styles from "./boundaries.module.css";

export function RouteSkeleton() {
  return (
    <div className={styles.skeleton} role="status" aria-label="Loading">
      <div className={styles.skeletonTitle} />
      <div className={styles.skeletonLineLong} />
      <div className={styles.skeletonLineMedium} />
      <div className={styles.skeletonGrid}>
        <div className={styles.skeletonCard} />
        <div className={styles.skeletonCard} />
        <div className={styles.skeletonCard} />
      </div>
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className={styles.skeleton} role="status" aria-label="Loading dashboard">
      <div className={styles.skeletonTitle} />
      <div className={styles.skeletonPanel}>
        <div className={styles.skeletonLineShort} />
        <div className={styles.skeletonLineMedium} />
        <div className={styles.skeletonLineLong} />
      </div>
      <div className={styles.skeletonGrid}>
        <div className={styles.skeletonCard} />
        <div className={styles.skeletonCard} />
      </div>
    </div>
  );
}

export function SearchSkeleton() {
  return (
    <div className={styles.skeleton} role="status" aria-label="Loading search results">
      <div className={styles.skeletonTitle} />
      <div className={styles.skeletonLineLong} />
      <div className={styles.skeletonGrid}>
        <div className={styles.skeletonCard} />
        <div className={styles.skeletonCard} />
        <div className={styles.skeletonCard} />
        <div className={styles.skeletonCard} />
        <div className={styles.skeletonCard} />
        <div className={styles.skeletonCard} />
      </div>
    </div>
  );
}