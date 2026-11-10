"use client";

import { useActionState } from "react";
import { sendTestimony, type ActionState } from "@/lib/marketplace/actions";
import { t } from "@/lib/messages";
import styles from "./forms.module.css";

const initial: ActionState = { error: "" };

export function TestimonyForm() {
  const [state, action, pending] = useActionState(sendTestimony, initial);

  return (
    <form className={styles.form} action={action}>
      {state.error ? (
        <p className={styles.error} role="alert">
          {state.error}
        </p>
      ) : null}
      <label>
        {t("testimony.role")}
        <input name="roleLine" placeholder="HR Manager • Nairobi Tech Ltd" required />
      </label>
      <label>
        {t("testimony.quote")}
        <textarea name="quote" minLength={20} maxLength={600} required />
      </label>
      <label>
        {t("testimony.rating")}
        <select name="rating" defaultValue="5">
          <option value="5">5</option>
          <option value="4.5">4.5</option>
          <option value="4">4</option>
          <option value="3">3</option>
          <option value="2">2</option>
          <option value="1">1</option>
        </select>
      </label>
      <button className={styles.submit} type="submit" disabled={pending}>
        {pending ? t("auth.working") : t("testimony.send")}
      </button>
    </form>
  );
}
