"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { LucideIcon } from "lucide-react";
import { useState } from "react";
import { Menu, X } from "lucide-react";
import styles from "./sidebar.module.css";

export type SidebarItem = {
  href: string;
  label: string;
  icon: LucideIcon;
};

export type SidebarProps = {
  items: SidebarItem[];
  title?: string;
};

export function Sidebar({ items, title }: SidebarProps) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <>
      <button
        className={styles.mobileToggle}
        onClick={() => setMobileOpen(true)}
        aria-label="Open navigation"
      >
        <Menu size={20} />
      </button>
      <aside
        className={[styles.sidebar, mobileOpen ? styles.mobileOpen : ""].filter(Boolean).join(" ")}
        aria-label={title ?? "Sidebar navigation"}
      >
        <div className={styles.mobileHeader}>
          {title ? <span className={styles.title}>{title}</span> : null}
          <button
            className={styles.mobileClose}
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation"
          >
            <X size={20} />
          </button>
        </div>
        <nav className={styles.nav}>
          {items.map((item) => {
            const active = pathname === item.href || pathname.startsWith(item.href + "/");
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={[styles.item, active ? styles.active : ""].filter(Boolean).join(" ")}
                onClick={() => setMobileOpen(false)}
              >
                <Icon size={18} aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </aside>
      {mobileOpen ? <div className={styles.backdrop} onClick={() => setMobileOpen(false)} aria-hidden="true" /> : null}
    </>
  );
}