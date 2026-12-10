import { Show, UserButton } from "@clerk/nextjs";
import { AccountMenu } from "@/components/AccountMenu";
import { clerkConfigured } from "@/lib/config";
import { getOptionalViewer } from "@/lib/marketplace/queries";
import { t } from "@/lib/messages";
import { NavLinks } from "./NavLinks";
import { Logo } from "./shared/Logo";
import styles from "./SiteHeader.module.css";

export async function PublicNavbar() {
  const viewer = await getOptionalViewer();

  const showFindTalent = !viewer || viewer.isAdmin || viewer.role === "employer";
  const showFindWork = !viewer || viewer.isAdmin || viewer.role === "candidate";

  const navItems: { href: string; label: string; dropdown?: boolean }[] = [
    { href: "/", label: t("nav.home") },
  ];
  if (showFindTalent) {
    navItems.push({ href: "/find-talent", label: "Find Talent", dropdown: true });
  }
  if (showFindWork) {
    navItems.push({ href: "/find-work", label: "Find Work", dropdown: true });
  }
  navItems.push(
    { href: "/how-it-works", label: "How It Works" },
    { href: "/about", label: "About Us" },
    { href: "/pricing", label: "Pricing" },
  );

  return (
    <header className={styles.bar}>
      <div className={styles.inner}>
        <Logo className={styles.brand} />
        <NavLinks
          label={t("nav.label")}
          items={navItems}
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
