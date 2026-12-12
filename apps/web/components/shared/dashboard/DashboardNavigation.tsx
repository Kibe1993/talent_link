import Link from "next/link";
import { navIconMap } from "@/components/ui/icon-map";
import type { NavigationGroup } from "@/lib/dashboard-nav";
import styles from "./DashboardNavigation.module.css";

export function DashboardNavigation({
  groups,
  pathname,
  onNavigate,
}: {
  groups: NavigationGroup[];
  pathname: string;
  onNavigate?: () => void;
}) {
  const sorted = [...groups].sort((a, b) => a.order - b.order);

  return (
    <>
      {sorted.map((group) => {
        const items = group.items.filter((item) => !item.pinned);
        if (items.length === 0) return null;
        return (
          <div key={group.label} className={styles.group}>
            <p className={styles.groupLabel}>{group.label}</p>
            <nav className={styles.nav} aria-label={group.label}>
              {items.map((item) => {
                const Icon = navIconMap[item.icon];
                const active = item.exactMatch
                  ? pathname === item.href
                  : pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`${styles.item} ${active ? styles.itemActive : ""}`}
                    aria-current={active ? "page" : undefined}
                    onClick={onNavigate}
                  >
                    <Icon className={styles.icon} aria-hidden="true" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>
        );
      })}
    </>
  );
}