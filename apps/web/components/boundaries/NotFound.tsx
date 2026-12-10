import Link from "next/link";
import styles from "./boundaries.module.css";

export function NotFound() {
  return (
    <div className={styles.notFoundPage}>
      <p className={styles.notFoundCode}>404</p>
      <h1 className={styles.notFoundTitle}>Page not found</h1>
      <p className={styles.notFoundBody}>
        The page you are looking for may have been moved, deleted, or never existed.
      </p>
      <div className={styles.notFoundLinks}>
        <Link href="/" className={styles.notFoundLink}>Home</Link>
        <Link href="/hire" className={styles.notFoundLink}>Find talent</Link>
        <Link href="/find-work" className={styles.notFoundLink}>Find work</Link>
        <Link href="/how-it-works" className={styles.notFoundLink}>How it works</Link>
      </div>
    </div>
  );
}