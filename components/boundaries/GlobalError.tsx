"use client";

import styles from "./boundaries.module.css";

export function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html className={styles.globalErrorHtml}>
      <body className={styles.globalErrorBody}>
        <div className={styles.globalErrorContent}>
          <h1 className={styles.globalErrorTitle}>Application error</h1>
          <p className={styles.globalErrorBody}>
            A critical error occurred. Please refresh the page or return to the homepage.
          </p>
          <button type="button" onClick={reset} className={styles.globalErrorLink}>
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}