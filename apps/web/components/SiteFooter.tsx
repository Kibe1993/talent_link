import { t } from "@/lib/messages";
import styles from "./SiteFooter.module.css";

export function SiteFooter() {
  return (
    <footer className={styles.footer}>
      <p>{t("footer.note")}</p>
    </footer>
  );
}
