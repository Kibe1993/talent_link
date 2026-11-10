"use client";

import { useActionState } from "react";
import { postJob, type ActionState } from "@/lib/marketplace/actions";
import { counties, qualifications } from "@/lib/marketplace/catalog";
import { t } from "@/lib/messages";
import { CategoryFields } from "./CategoryFields";
import styles from "./forms.module.css";

const initial: ActionState = { error: "" };

export function JobForm() {
  const [state, action, pending] = useActionState(postJob, initial);

  return (
    <form className={styles.form} action={action}>
      {state.error ? (
        <p className={styles.error} role="alert">
          {state.error}
        </p>
      ) : null}
      <label>
        {t("jobs.jobTitle")}
        <input name="title" required />
      </label>
      <div className={styles.grid}>
        <CategoryFields />
        <label>
          {t("profile.qualification")}
          <select name="qualification" defaultValue="Certificate">
            {qualifications.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </label>
        <label>
          {t("profile.county")}
          <select name="county" defaultValue="Nairobi">
            {counties.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </label>
      </div>
      <label>
        {t("jobs.description")}
        <textarea name="description" required />
      </label>
      <button className={styles.submit} type="submit" disabled={pending}>
        {pending ? t("auth.working") : t("jobs.submit")}
      </button>
    </form>
  );
}
