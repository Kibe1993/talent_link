import Link from "next/link";
import { Show, UserButton } from "@clerk/nextjs";
import { AccountMenu } from "@/components/AccountMenu";
import { clerkConfigured } from "@/lib/config";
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
          <span className={styles.hr} aria-hidden="true">✦</span>
          <span className={styles.nameCol}>
            <span className={styles.name}>TALENT LINK</span>
            <span className={styles.tag}>Find talent. Create opportunity.</span>
          </span>
        </Link>
        <NavLinks
          label={t("nav.label")}
          items={[
            { href: "/", label: t("nav.home") },
            { href: "/find-talent", label: "Find Talent" },
            { href: "/find-work", label: "Find Work" },
            { href: "/how-it-works", label: "How It Works" },
            { href: "/about", label: "About Us" },
            { href: "/packages", label: "Pricing" },
          ]}
        />
        <div className={styles.actions}>
          <AccountMenu viewer={viewer} clerk={clerkConfigured} />
          {clerkConfigured ? (
            <Show when="signed-in">
              <UserButton />
            </Show>
          ) : null}
        </div>
      </div>
    </header>
  );
}
