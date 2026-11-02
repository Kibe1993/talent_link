import Link from "next/link";
import { t } from "@/lib/messages";
import styles from "./SiteHeader.module.css";

export function SiteHeader() {
  return (
    <header className={styles.header}>
      <Link className={styles.brand} href="/">
        HRAssistant
      </Link>
      <nav className={styles.nav} aria-label={t("nav.label")}>
        <Link href="/counties">{t("nav.counties")}</Link>
        <Link href="/dashboard">{t("nav.dashboard")}</Link>
        <Link href="/sign-in">{t("nav.signIn")}</Link>
        <Link className={styles.signup} href="/sign-up">
          {t("nav.signUp")}
        </Link>
      </nav>
    </header>
  );
}
