"use client";

import styles from "./job-application-flow.module.css";
import { logCvChoice } from "@/lib/marketplace/actions";

export type ApplicationMethod = "written" | "prefilled";

export function ApplicationMethodSelector({ method, onSelect, hasResumeOnFile, jobId, resumeDocumentId }: {
  method: ApplicationMethod | null;
  onSelect: (method: ApplicationMethod) => void;
  hasResumeOnFile: boolean;
  jobId: string;
  resumeDocumentId?: string | null;
}) {
  return (
    <div className={styles.methodSelector}>
      <h3 className={styles.stepTitle}>How would you like to apply?</h3>
      <div className={styles.methodCards}>
        <button
          type="button"
          className={`${styles.methodCard} ${method === "written" ? styles.methodCardActive : ""}`}
          onClick={() => {
            void logCvChoice({ jobId, cvChoice: "written" });
            onSelect("written");
          }}
        >
          <h4>Write a new CV</h4>
          <p>Write your CV from scratch in the application form.</p>
        </button>
        <button
          type="button"
          className={`${styles.methodCard} ${method === "prefilled" ? styles.methodCardActive : ""}`}
          onClick={() => {
            if (!hasResumeOnFile) return;
            void logCvChoice({ jobId, cvChoice: "prefilled", resumeDocumentId });
            onSelect("prefilled");
          }}
          disabled={!hasResumeOnFile}
          title={!hasResumeOnFile ? "No resume on file" : undefined}
        >
          <h4>Prefill from my uploaded CV</h4>
          <p>{hasResumeOnFile ? "Use the CV from your profile. You cannot edit it during the application." : "No resume on file. Upload one from your documents first."}</p>
        </button>
      </div>
    </div>
  );
}