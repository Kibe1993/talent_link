"use client";

import { useState, useTransition, useRef } from "react";
import { postJob, type ActionState } from "@/lib/marketplace/actions";
import { counties, qualifications } from "@/lib/marketplace/catalog";
import { t } from "@/lib/messages";
import { CategoryFields } from "./CategoryFields";
import { employmentTypes } from "@/lib/marketplace/types";
import styles from "./forms.module.css";

export function JobForm() {
  const [state, setState] = useState<ActionState>({ error: "" });
  const [pending, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);

  function handleSubmit() {
    if (!formRef.current) return;
    const formData = new FormData(formRef.current);
    startTransition(async () => {
      const result = await postJob({ error: "" }, formData);
      setState(result);
    });
  }

  return (
    <form className={styles.form} ref={formRef} onSubmit={(e) => e.preventDefault()}>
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
        <label>
          {t("jobs.employmentType")}
          <select name="employmentType" defaultValue="full-time">
            {employmentTypes.map((item) => <option key={item} value={item}>{t(`jobs.employmentTypes.${item}`)}</option>)}
          </select>
        </label>
        <label>
          {t("jobs.experience")}
          <input name="experienceMinYears" type="number" min={0} max={60} defaultValue={0} required />
        </label>
        <label>
          {t("jobs.deadline")}
          <input name="applicationDeadline" type="date" />
        </label>
      </div>
      <label>
        {t("jobs.skills")}
        <input name="skills" placeholder="Accounting, Excel, payroll" />
        <span className={styles.hint}>{t("profile.skillsHint")}</span>
      </label>
      <label>
        {t("jobs.description")}
        <textarea name="description" required />
      </label>
      <button className={styles.submit} type="button" disabled={pending} onClick={handleSubmit}>
        {pending ? t("auth.working") : t("jobs.submit")}
      </button>
    </form>
  );
}
