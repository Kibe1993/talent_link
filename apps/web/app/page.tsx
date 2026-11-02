import Link from "next/link";
import { t } from "@/lib/messages";
import styles from "./page.module.css";

export default function HomePage() {
  return (
    <div className={styles.page}>
      <p className={styles.eyebrow}>{t("home.eyebrow")}</p>
      <h1 className={styles.title}>{t("home.title")}</h1>
      <p className={styles.lead}>{t("home.lead")}</p>
      <div className={styles.actions}>
        <Link className={styles.primary} href="/sign-in">
          {t("home.primary")}
        </Link>
        <Link className={styles.secondary} href="/counties">
          {t("home.secondary")}
        </Link>
      </div>
      <section className={styles.panel}>
        <h2>{t("home.audiencesTitle")}</h2>
        <p>{t("home.audiences")}</p>
      </section>
      <section className={styles.panel}>
        <h2>{t("home.statusTitle")}</h2>
        <p>{t("home.status")}</p>
      </section>
    </div>
  );
}
