"use client";

import { useActionState } from "react";
import { saveEmployerProfile, type ActionState } from "@/lib/marketplace/actions";
import { counties } from "@/lib/marketplace/catalog";
import { t } from "@/lib/messages";
import styles from "./forms.module.css";

const initial: ActionState = { error: "" };

export function EmployerProfileForm({
  organization,
  county,
  about,
}: {
  organization: string;
  county: string;
  about: string;
}) {
  const [state, action, pending] = useActionState(saveEmployerProfile, initial);

  return (
    <form className={styles.form} action={action}>
      {state.error ? (
        <p className={styles.error} role="alert">
          {state.error}
        </p>
      ) : null}
      <label>
        {t("employer.organization")}
        <input name="organization" defaultValue={organization} required />
      </label>
      <label>
        {t("employer.county")}
        <select name="county" defaultValue={county || counties[0]}>
          {counties.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>
      </label>
      <label>
        {t("employer.about")}
        <textarea name="about" defaultValue={about} rows={4} />
      </label>
      <button className={styles.submit} type="submit" disabled={pending}>
        {pending ? t("auth.working") : t("employer.save")}
      </button>
    </form>
  );
}
