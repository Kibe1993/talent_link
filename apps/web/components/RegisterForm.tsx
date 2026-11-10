"use client";

import { useActionState } from "react";
import Link from "next/link";
import { register, type ActionState } from "@/lib/marketplace/actions";
import { t } from "@/lib/messages";
import styles from "./forms.module.css";

const initial: ActionState = { error: "" };

export function RegisterForm({ role }: { role?: string }) {
  const [state, action, pending] = useActionState(register, initial);
  const employer = role === "employer";

  return (
    <form className={styles.form} action={action}>
      {state.error ? (
        <p className={styles.error} role="alert">
          {state.error}
        </p>
      ) : null}
      <div className={styles.roles}>
        <label className={styles.role}>
          <input type="radio" name="role" value="candidate" defaultChecked={!employer} />
          <strong>{t("auth.candidate")}</strong>
          <span className={styles.hint}>{t("auth.candidateHelp")}</span>
        </label>
        <label className={styles.role}>
          <input type="radio" name="role" value="employer" defaultChecked={employer} />
          <strong>{t("auth.employer")}</strong>
          <span className={styles.hint}>{t("auth.employerHelp")}</span>
        </label>
      </div>
      <label>
        {t("auth.name")}
        <input name="name" autoComplete="name" required />
      </label>
      <label>
        {t("auth.email")}
        <input name="email" type="email" autoComplete="email" required />
      </label>
      <label>
        {t("auth.password")}
        <input name="password" type="password" autoComplete="new-password" minLength={8} required />
      </label>
      <button className={styles.submit} type="submit" disabled={pending}>
        {pending ? t("auth.working") : t("auth.createAccount")}
      </button>
      <Link className={styles.link} href="/sign-in">
        {t("auth.haveAccount")}
      </Link>
    </form>
  );
}
