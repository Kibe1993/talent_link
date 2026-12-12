"use client";

import { useRef, useState } from "react";
import { Bell, Menu, X } from "lucide-react";
import { Logo } from "@/components/shared/Logo";
import type { DashboardUser, NavigationGroup } from "@/lib/dashboard-nav";
import { AccountDropdown } from "./AccountDropdown";
import { MobileDashboardNavigation } from "./MobileDashboardNavigation";
import styles from "./DashboardHeader.module.css";

export function DashboardHeader({
  user,
  nav,
  showSidebarToggle,
}: {
  user: DashboardUser;
  nav?: NavigationGroup[];
  showSidebarToggle: boolean;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);

  return (
    <header className={styles.header}>
      <div className={styles.left}>
        {showSidebarToggle ? (
          <button
            ref={toggleRef}
            type="button"
            className={styles.toggle}
            aria-label={mobileOpen ? "Close navigation" : "Open navigation"}
            aria-expanded={mobileOpen}
            aria-controls="dashboard-mobile-drawer"
            onClick={() => setMobileOpen((o) => !o)}
          >
            {mobileOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
          </button>
        ) : null}
        <div className={styles.brand}>
          <Logo />
        </div>
      </div>
      <div className={styles.actions}>
        <button type="button" className={styles.notificationButton} aria-label="Notifications">
          <Bell aria-hidden="true" />
        </button>
        <AccountDropdown user={user} />
      </div>
      {showSidebarToggle && nav ? (
        <MobileDashboardNavigation
          nav={nav}
          user={user}
          open={mobileOpen}
          onClose={() => {
            setMobileOpen(false);
            toggleRef.current?.focus();
          }}
          toggleRef={toggleRef}
        />
      ) : null}
    </header>
  );
}