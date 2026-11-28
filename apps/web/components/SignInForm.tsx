"use client";

import { useActionState } from "react";
import Link from "next/link";
import { signIn, type ActionState } from "@/lib/marketplace/actions";
import { t } from "@/lib/messages";
import styles from "./forms.module.css";

const initial: ActionState = { error: "" };

export function SignInForm({ account, showDemo }: { account: "candidate" | "employer"; showDemo: boolean }) {
  const [state, action, pending] = useActionState(signIn, initial);

  return (
    <form className={styles.form} action={action}>
      <input type="hidden" name="account" value={account} />
      {state.error ? (
        <p className={styles.error} role="alert">
          {state.error}
        </p>
      ) : null}
      <label>
        {t("auth.email")}
        <input name="email" type="email" autoComplete="email" required />
      </label>
      <label>
        {t("auth.password")}
        <input name="password" type="password" autoComplete="current-password" required />
      </label>
      <button className={styles.submit} type="submit" disabled={pending}>
        {pending ? t("auth.working") : t("auth.submit")}
      </button>
      {showDemo ? <div className={styles.demo}>
        <strong>{t("auth.demoTitle")}</strong>
        <p>{t("auth.demoBody")}</p>
        <p>
          <code>{t("auth.demoBrowse")}</code>
        </p>
        <p>
          <code>{t("auth.demoMember")}</code>
        </p>
      </div> : null}
      <Link className={styles.link} href={`/get-started/${account}`}>
        {t("auth.create")}
      </Link>
    </form>
  );
}
