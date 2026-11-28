"use client";

import { useActionState } from "react";
import { applyToJob, type ActionState } from "@/lib/marketplace/actions";
import { t } from "@/lib/messages";
import styles from "./forms.module.css";

const initial: ActionState = { error: "" };

export function JobApplicationForm({ jobId }: { jobId: string }) {
  const [state, action, pending] = useActionState(applyToJob, initial);
  return <form className={styles.form} action={action}>
    {state.error ? <p className={styles.error} role="alert">{state.error}</p> : null}
    <input type="hidden" name="jobId" value={jobId} />
    <label>Your application message<textarea name="message" minLength={20} maxLength={2000} required /></label>
    <button className={styles.submit} type="submit" disabled={pending}>{pending ? t("auth.working") : "Apply for this job"}</button>
  </form>;
}
