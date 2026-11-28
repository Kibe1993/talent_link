import Link from "next/link";
import { t } from "@/lib/messages";
import styles from "./SiteFooter.module.css";

export function SiteFooter() {
  return (
    <footer className={styles.footer}>
      <div className={styles.inner}>
        <p>{t("footer.note")}</p>
        <nav className={styles.links} aria-label={t("footer.browse")}>
          <Link href="/hire">{t("nav.hire")}</Link>
          <Link href="/get-hired">{t("nav.getHired")}</Link>
          <Link href="/packages">{t("nav.packages")}</Link>
          <Link href="/jobs">{t("nav.jobs")}</Link>
          <Link href="/contact">{t("nav.contact")}</Link>
          <Link href="/faq">FAQ</Link>
          <Link href="/counties">{t("nav.counties")}</Link>
          <a href="/how-hr-assistant-works.pdf" download>
            {t("footer.guide")}
          </a>
        </nav>
      </div>
    </footer>
  );
}
