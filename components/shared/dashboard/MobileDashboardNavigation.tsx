"use client";

import { useEffect, useRef, type RefObject } from "react";
import { usePathname } from "next/navigation";
import { Logo } from "@/components/shared/Logo";
import type { DashboardUser, NavigationGroup } from "@/lib/dashboard-nav";
import { DashboardNavigation } from "./DashboardNavigation";
import { VerificationBadge } from "./VerificationBadge";
import styles from "./MobileDashboardNavigation.module.css";

export function MobileDashboardNavigation({
  nav,
  user,
  open,
  onClose,
  toggleRef,
}: {
  nav: NavigationGroup[];
  user: DashboardUser;
  open: boolean;
  onClose: () => void;
  toggleRef: RefObject<HTMLButtonElement | null>;
}) {
  const pathname = usePathname();
  const prevPath = useRef(pathname);

  useEffect(() => {
    if (prevPath.current !== pathname) {
      prevPath.current = pathname;
      onClose();
    }
  }, [pathname, onClose]);

  useEffect(() => {
    if (!open) return;
    const drawer = document.getElementById("dashboard-mobile-drawer");
    if (!drawer) return;

    const controls = drawer.querySelectorAll<HTMLElement>("a[href], button:not([disabled])");
    controls[0]?.focus();

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        onClose();
        toggleRef.current?.focus();
        return;
      }
      if (e.key === "Tab" && controls.length > 0) {
        const first = controls[0];
        const last = controls[controls.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose, toggleRef]);

  useEffect(() => {
    const query = window.matchMedia("(min-width: 64rem)");
    function handleChange() {
      if (query.matches) onClose();
    }
    query.addEventListener("change", handleChange);
    return () => query.removeEventListener("change", handleChange);
  }, [onClose]);

  return (
    <>
      {open ? (
        <button
          className={styles.backdrop}
          type="button"
          aria-label="Close navigation"
          onClick={onClose}
        />
      ) : null}
      <div
        id="dashboard-mobile-drawer"
        className={`${styles.drawer} ${open ? styles.drawerOpen : ""}`}
        role={open ? "dialog" : undefined}
        aria-modal={open ? true : undefined}
        aria-label="Dashboard navigation"
      >
        <div className={styles.brand}>
          <Logo />
          {user.role === "employer" || user.role === "candidate" ? (
            <div className={styles.badgeWrap}>
              <VerificationBadge status={user.verificationStatus} />
            </div>
          ) : null}
        </div>
        <div className={styles.navWrap}>
          <DashboardNavigation groups={nav} pathname={pathname ?? "/"} onNavigate={onClose} />
        </div>
      </div>
    </>
  );
}