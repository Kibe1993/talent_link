"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Menu, X } from "lucide-react";
import { Logo } from "@/components/shared/Logo";
import { navIconMap } from "./icon-map";
import type { IconId } from "@/lib/nav-icons";
import styles from "./sidebar.module.css";

export type SidebarItem = {
  href: string;
  label: string;
  icon: IconId;
};

export type SidebarProps = {
  items: SidebarItem[];
  title?: string;
};

export function Sidebar({ items, title }: SidebarProps) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const sidebarRef = useRef<HTMLElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);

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
      } else if (event.key === "Tab" && firstControl && lastControl) {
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

  function closeMenu() {
    setMobileOpen(false);
    toggleRef.current?.focus();
  }

  return (
    <>
      <button
        className={styles.mobileToggle}
        ref={toggleRef}
        onClick={() => setMobileOpen((open) => !open)}
        aria-label={mobileOpen ? "Close navigation" : "Open navigation"}
        aria-expanded={mobileOpen}
        aria-controls="app-sidebar"
      >
        <Menu size={20} />
      </button>
      <aside
        id="app-sidebar"
        ref={sidebarRef}
        className={[styles.sidebar, mobileOpen ? styles.mobileOpen : ""].filter(Boolean).join(" ")}
        role={mobileOpen ? "dialog" : undefined}
        aria-modal={mobileOpen ? true : undefined}
        aria-label={title ?? "Sidebar navigation"}
      >
        <div className={styles.brand}><Logo /></div>
        <div className={styles.mobileHeader}>
          {title ? <span className={styles.title}>{title}</span> : null}
          <button
            className={styles.mobileClose}
            onClick={closeMenu}
            aria-label="Close navigation"
          >
            <X size={20} />
          </button>
        </div>
        <nav className={styles.nav}>
          {items.map((item) => {
            const active = pathname === item.href || pathname.startsWith(item.href + "/");
            const Icon = navIconMap[item.icon];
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
      {mobileOpen ? (
        <button
          className={styles.backdrop}
          type="button"
          aria-label="Close navigation"
          onClick={closeMenu}
        />
      ) : null}
    </>
  );
}
