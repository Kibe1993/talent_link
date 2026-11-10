"use client";

import { useActionState } from "react";
import { sendContact, type ActionState } from "@/lib/marketplace/actions";
import { t } from "@/lib/messages";
import styles from "./forms.module.css";

const initial: ActionState = { error: "" };

export function ContactForm() {
  const [state, action, pending] = useActionState(sendContact, initial);

  return (
    <form className={styles.form} action={action}>
      {state.error ? (
        <p className={styles.error} role="alert">
          {state.error}
        </p>
      ) : null}
      <label>
        {t("contact.name")}
        <input name="name" required />
      </label>
      <label>
        {t("contact.email")}
        <input name="email" type="email" required />
      </label>
      <label>
        {t("contact.message")}
        <textarea name="message" required />
      </label>
      <button className={styles.submit} type="submit" disabled={pending}>
        {pending ? t("auth.working") : t("contact.send")}
      </button>
    </form>
  );
}
