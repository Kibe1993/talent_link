import Link from "next/link";
import { signOut } from "@/lib/marketplace/actions";
import { getViewer } from "@/lib/marketplace/queries";
import { t } from "@/lib/messages";
import { NavLinks } from "./NavLinks";
import styles from "./SiteHeader.module.css";

export async function SiteHeader() {
  const viewer = await getViewer();

  return (
    <header className={styles.bar}>
      <div className={styles.inner}>
        <Link className={styles.brand} href="/">
          <span className={styles.hr}>HR</span>
          <span className={styles.nameCol}>
            <span className={styles.name}>Assistant</span>
            <span className={styles.tag}>Your Talent Link</span>
          </span>
        </Link>
        <NavLinks
          label={t("nav.label")}
          items={[
            { href: "/", label: t("nav.home") },
            { href: "/hire", label: t("nav.hire") },
            { href: "/get-hired", label: t("nav.getHired") },
            { href: "/packages", label: t("nav.packages") },
            { href: "/contact", label: t("nav.contact") },
          ]}
        />
        <div className={styles.actions}>
          {viewer ? (
            <>
              <Link className={styles.account} href="/account">
                {viewer.name}
              </Link>
              <form action={signOut}>
                <button className={styles.signOut} type="submit">
                  {t("nav.signOut")}
                </button>
              </form>
            </>
          ) : (
            <>
              <Link className={styles.signIn} href="/sign-in">
                {t("nav.signIn")}
              </Link>
              <Link className={styles.getStarted} href="/get-started">
                {t("nav.getStarted")}
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
