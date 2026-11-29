import { Show, UserButton } from "@clerk/nextjs";
import { AccountMenu } from "@/components/AccountMenu";
import { clerkConfigured } from "@/lib/config";
import { getViewer } from "@/lib/marketplace/queries";
import { t } from "@/lib/messages";
import { NavLinks } from "./NavLinks";
import { Logo } from "./shared/Logo";
import styles from "./SiteHeader.module.css";

export async function PublicNavbar() {
  const viewer = await getViewer();

  return (
    <header className={styles.bar}>
      <div className={styles.inner}>
        <Logo className={styles.brand} />
        <NavLinks
          label={t("nav.label")}
          items={[
            { href: "/", label: t("nav.home") },
            { href: "/find-talent", label: "Find Talent", dropdown: true },
            { href: "/find-work", label: "Find Work", dropdown: true },
            { href: "/how-it-works", label: "How It Works" },
            { href: "/about", label: "About Us" },
            { href: "/pricing", label: "Pricing" },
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

export const SiteHeader = PublicNavbar;
