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
      <input type="hidden" name="role" value={employer ? "employer" : "candidate"} />
      <p>{employer ? t("auth.employerHelp") : t("auth.candidateHelp")}</p>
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
      <Link className={styles.link} href={employer ? "/sign-in/employer" : "/sign-in/candidate"}>
        {t("auth.haveAccount")}
      </Link>
    </form>
  );
}
