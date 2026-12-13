"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { ChevronDown, Menu, X } from "lucide-react";
import styles from "./SiteHeader.module.css";

export function NavLinks({ items, label }: { items: { href: string; label: string; dropdown?: boolean }[]; label: string }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);

  return (
    <>
      <button className={styles.mobileToggle} type="button" aria-label={open ? "Close navigation" : "Open navigation"} aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? <X size={21} /> : <Menu size={21} />}
      </button>
      <nav className={`${styles.nav} ${open ? styles.navOpen : ""}`} aria-label={label}>
        {items.map((item) => {
          const active = item.href === "/" ? path === "/" : path === item.href || path.startsWith(`${item.href}/`);
          return (
            <Link key={item.href} href={item.href} onClick={() => setOpen(false)} className={active ? styles.active : undefined} aria-current={active ? "page" : undefined}>
              <span>{item.label}</span>
              {item.dropdown ? <ChevronDown className={styles.navChevron} size={14} aria-hidden="true" /> : null}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
