"use client";

import { useTransition, useState } from "react";
import { selectRole } from "@/lib/server/actions/onboarding";
import shell from "@/components/shell.module.css";
import styles from "@/app/get-started/role-chooser.module.css";

export function RoleChooser() {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function choose(account: "candidate" | "employer") {
    setError(null);
    const formData = new FormData();
    formData.set("account", account);
    startTransition(async () => {
      const result = await selectRole(formData);
      if (!result.ok) {
        setError(result.error);
      }
    });
  }

  return (
    <div className={shell.page}>
      <h1 className={shell.title}>Welcome to Talent Link</h1>
      <p className={shell.lead}>How would you like to use Talent Link?</p>
      <div className={shell.panel}>
        <div className={shell.options}>
          <button
            type="button"
            className={styles.choiceCard}
            disabled={isPending}
            onClick={() => choose("candidate")}
          >
            <span className={styles.choiceTitle}>I am looking for employment — Candidate</span>
            <span className={styles.choiceDescription}>
              Create your professional profile, discover opportunities and apply for jobs.
            </span>
          </button>
          <button
            type="button"
            className={styles.choiceCard}
            disabled={isPending}
            onClick={() => choose("employer")}
          >
            <span className={styles.choiceTitle}>I am looking to hire talent — Employer</span>
            <span className={styles.choiceDescription}>
              Build your company presence, publish vacancies and find suitable candidates.
            </span>
          </button>
        </div>
        {error ? <p className={styles.error}>{error}</p> : null}
        {isPending ? <p className={styles.pending}>Saving your selection…</p> : null}
      </div>
    </div>
  );
}