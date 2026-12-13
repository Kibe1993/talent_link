import type { ReactNode } from "react";
import type { DashboardUser, NavigationGroup } from "@/lib/dashboard-nav";
import { DashboardSidebar } from "./DashboardSidebar";
import { DashboardHeader } from "./DashboardHeader";
import styles from "./DashboardLayout.module.css";

export function DashboardLayout({
  nav,
  user,
  children,
}: {
  nav: NavigationGroup[];
  user: DashboardUser;
  children: ReactNode;
}) {
  return (
    <div className={styles.shell}>
      <DashboardSidebar nav={nav} user={user} />
      <div className={styles.mainColumn}>
        <DashboardHeader user={user} nav={nav} showSidebarToggle={true} />
        <main className={styles.content}>{children}</main>
      </div>
    </div>
  );
}