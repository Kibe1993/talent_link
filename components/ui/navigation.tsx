"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Menu, X } from "lucide-react";
import styles from "./navigation.module.css";

export type NavItem = {
  href: string;
  label: string;
};

export type NavigationProps = {
  items: NavItem[];
  authItems?: NavItem[];
};

export function Navigation({ items, authItems = [] }: NavigationProps) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  return (
    <header className={styles.header}>
      <div className={styles.container}>
        <Link href="/" className={styles.logo} onClick={() => setOpen(false)}>
          <span className={styles.logoText}>Talent Link</span>
        </Link>
        <nav className={[styles.nav, open ? styles.navOpen : ""].filter(Boolean).join(" ")} aria-label="Main navigation">
          {items.map((item) => {
            const active = pathname === item.href || (item.href !== "/" && pathname.startsWith(item.href));
            return (
              <Link
                key={item.href}
                href={item.href}
                className={[styles.link, active ? styles.active : ""].filter(Boolean).join(" ")}
                onClick={() => setOpen(false)}
              >
                {item.label}
              </Link>
            );
          })}
          {authItems.length > 0 ? (
            <div className={styles.authGroup}>
              {authItems.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className={[styles.authLink, item.href.includes("register") ? styles.registerLink : ""].filter(Boolean).join(" ")}
                  onClick={() => setOpen(false)}
                >
                  {item.label}
                </Link>
              ))}
            </div>
          ) : null}
        </nav>
        <button
          className={styles.mobileToggle}
          onClick={() => setOpen(!open)}
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
        >
          {open ? <X size={24} /> : <Menu size={24} />}
        </button>
      </div>
    </header>
  );
}