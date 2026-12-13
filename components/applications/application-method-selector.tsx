"use client";

import styles from "./job-application-flow.module.css";

export type ApplicationMethod = "profile" | "resume";

export function ApplicationMethodSelector({ method, onSelect }: {
  method: ApplicationMethod | null;
  onSelect: (method: ApplicationMethod) => void;
}) {
  return (
    <div className={styles.methodSelector}>
      <h3 className={styles.stepTitle}>How would you like to apply?</h3>
      <div className={styles.methodCards}>
        <button
          type="button"
          className={`${styles.methodCard} ${method === "profile" ? styles.methodCardActive : ""}`}
          onClick={() => onSelect("profile")}
        >
          <h4>Use my profile</h4>
          <p>Pre-fill the application with information from your Talent Link profile.</p>
        </button>
        <button
          type="button"
          className={`${styles.methodCard} ${method === "resume" ? styles.methodCardActive : ""}`}
          onClick={() => onSelect("resume")}
        >
          <h4>Upload a resume</h4>
          <p>Upload a CV and we&apos;ll extract the information for you to review.</p>
        </button>
      </div>
    </div>
  );
}