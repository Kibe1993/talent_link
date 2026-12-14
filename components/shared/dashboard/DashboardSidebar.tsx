"use client";

import { usePathname } from "next/navigation";
import { Logo } from "@/components/shared/Logo";
import type { DashboardUser, NavigationGroup } from "@/lib/dashboard-nav";
import { DashboardNavigation } from "./DashboardNavigation";
import { VerificationBadge } from "./VerificationBadge";
import styles from "./DashboardSidebar.module.css";

export function DashboardSidebar({
  nav,
  user,
}: {
  nav: NavigationGroup[];
  user: DashboardUser;
}) {
  const pathname = usePathname() ?? "/";

  return (
    <aside id="dashboard-sidebar" className={styles.sidebar}>
      <div className={styles.brand}>
        <Logo />
        {user.role === "employer" || user.role === "candidate" ? (
          <div className={styles.badgeWrap}>
            <VerificationBadge status={user.verificationStatus} />
          </div>
        ) : null}
      </div>
      <div className={styles.navWrap}>
        <DashboardNavigation groups={nav} pathname={pathname} />
      </div>
    </aside>
  );
}