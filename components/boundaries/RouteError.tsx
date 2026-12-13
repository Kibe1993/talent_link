"use client";

import Link from "next/link";
import { AlertCircle, RefreshCw, Home } from "lucide-react";
import styles from "./boundaries.module.css";

export function RouteError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className={styles.errorPage}>
      <AlertCircle className={styles.errorIcon} size={48} aria-hidden="true" />
      <h1 className={styles.errorTitle}>Something went wrong</h1>
      <p className={styles.errorBody}>
        An unexpected error occurred while loading this page. Please try again.
        If the problem persists, the issue has been logged and our team will look into it.
      </p>
      <div className={styles.errorActions}>
        <button type="button" onClick={reset} className={styles.retryButton}>
          <RefreshCw size={16} aria-hidden="true" />
          Try again
        </button>
        <Link href="/" className={styles.homeLink}>
          <Home size={16} aria-hidden="true" />
          Go home
        </Link>
      </div>
    </div>
  );
}