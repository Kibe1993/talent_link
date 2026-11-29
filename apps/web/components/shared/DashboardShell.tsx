"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { LucideIcon } from "lucide-react";
import { Bell, ChevronDown, Menu, X } from "lucide-react";
import { Logo } from "./Logo";
import styles from "./DashboardShell.module.css";

export type DashboardNavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  pinned?: boolean;
  onSelect?: () => void;
};

type DashboardShellProps = {
  items: DashboardNavItem[];
  name: string;
  initials?: string;
  children: ReactNode;
};

export function DashboardShell({ items, name, initials, children }: DashboardShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = usePathname();
  const sidebarRef = useRef<HTMLElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const avatarLabel = initials ?? name.trim().split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase();

  useEffect(() => {
    if (!mobileOpen) return;

    const controls = sidebarRef.current?.querySelectorAll<HTMLElement>("a[href], button:not([disabled])");
    const firstControl = controls?.[0];
    const lastControl = controls?.[controls.length - 1];
    firstControl?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMobileOpen(false);
        toggleRef.current?.focus();
        return;
      }

      if (event.key === "Tab" && firstControl && lastControl) {
        if (event.shiftKey && document.activeElement === firstControl) {
          event.preventDefault();
          lastControl.focus();
        } else if (!event.shiftKey && document.activeElement === lastControl) {
          event.preventDefault();
          firstControl.focus();
        }
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [mobileOpen]);

  function closeMobileMenu() {
    setMobileOpen(false);
    toggleRef.current?.focus();
  }

  function renderItem(item: DashboardNavItem) {
    const Icon = item.icon;
    const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
    const className = [styles.navItem, active ? styles.active : ""].filter(Boolean).join(" ");
    const content = (
      <>
        <Icon className={styles.navIcon} aria-hidden="true" />
        <span>{item.label}</span>
      </>
    );

    if (item.onSelect) {
      return (
        <button
          className={className}
          key={item.href}
          type="button"
          onClick={() => {
            item.onSelect?.();
            setMobileOpen(false);
          }}
        >
          {content}
        </button>
      );
    }

    return (
      <Link
        aria-current={active ? "page" : undefined}
        className={className}
        href={item.href}
        key={item.href}
        onClick={() => setMobileOpen(false)}
      >
        {content}
      </Link>
    );
  }

  return (
    <div className={styles.shell}>
      {mobileOpen ? (
        <button
          className={styles.backdrop}
          type="button"
          aria-label="Close dashboard navigation"
          onClick={closeMobileMenu}
        />
      ) : null}
      <aside
        id="dashboard-sidebar"
        ref={sidebarRef}
        className={[styles.sidebar, mobileOpen ? styles.sidebarOpen : ""].filter(Boolean).join(" ")}
        role={mobileOpen ? "dialog" : undefined}
        aria-modal={mobileOpen ? true : undefined}
        aria-label="Dashboard navigation"
      >
        <div className={styles.brand}><Logo /></div>
        <nav className={styles.navigation} aria-label="Dashboard navigation">
          {items.filter((item) => !item.pinned).map(renderItem)}
        </nav>
        {items.some((item) => item.pinned) ? (
          <nav className={styles.pinnedNavigation} aria-label="Account navigation">
            {items.filter((item) => item.pinned).map(renderItem)}
          </nav>
        ) : null}
      </aside>
      <div className={styles.mainColumn}>
        <header className={styles.topbar}>
          <button
            className={styles.mobileToggle}
            ref={toggleRef}
            type="button"
            aria-label={mobileOpen ? "Close dashboard navigation" : "Open dashboard navigation"}
            aria-expanded={mobileOpen}
            aria-controls="dashboard-sidebar"
            onClick={() => setMobileOpen((open) => !open)}
          >
            {mobileOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
          </button>
          <div className={styles.accountActions}>
            <button className={styles.notificationButton} type="button" aria-label="Notifications">
              <Bell aria-hidden="true" />
            </button>
            <details className={styles.accountMenu}>
              <summary>
                <span className={styles.avatar} aria-hidden="true">{avatarLabel || "TL"}</span>
                <span className={styles.accountName}>{name}</span>
                <ChevronDown className={styles.accountChevron} aria-hidden="true" />
              </summary>
              <div className={styles.accountPanel}>
                <span>{name}</span>
              </div>
            </details>
          </div>
        </header>
        <main className={styles.content}>{children}</main>
      </div>
    </div>
  );
}
