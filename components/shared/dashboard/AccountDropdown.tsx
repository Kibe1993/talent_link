"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { useClerk } from "@clerk/nextjs";
import type { DashboardUser } from "@/lib/dashboard-nav";
import styles from "./AccountDropdown.module.css";

const profileHref: Record<DashboardUser["role"], string> = {
  candidate: "/candidate/profile",
  employer: "/employer/profile",
  admin: "/admin",
};

const roleLabel: Record<DashboardUser["role"], string> = {
  candidate: "Candidate",
  employer: "Employer",
  admin: "Administrator",
};

function Avatar({ url, initials }: { url: string; initials: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return <span className={styles.avatarFallback}>{initials || "TL"}</span>;
  }
  return (
    <img
      className={styles.avatar}
      src={url}
      alt=""
      width={36}
      height={36}
      onError={() => setFailed(true)}
    />
  );
}

export function AccountDropdown({ user }: { user: DashboardUser }) {
  const [open, setOpen] = useState(false);
  const [signOutError, setSignOutError] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const clerk = useClerk();

  const initials = user.name.trim().split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase();

  useEffect(() => {

    if (!open) return;
    const menu = menuRef.current;
    if (!menu) return;

    const controls = menu.querySelectorAll<HTMLElement>("a[href], button:not([disabled])");
    controls[0]?.focus();

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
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

    function handleOutsideClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleOutsideClick);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleOutsideClick);
    };
  }, [open]);

  async function handleSignOut() {
    try {
      await clerk.signOut();
    } catch {
      setSignOutError(true);
    }
  }

  function toggle() {
    setOpen((prev) => !prev);
    setSignOutError(false);
  }

  return (
    <div className={styles.container}>
      <button
        ref={triggerRef}
        type="button"
        className={styles.trigger}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={toggle}
      >
        {user.avatarUrl ? (
          <Avatar key={user.avatarUrl} url={user.avatarUrl} initials={initials} />
        ) : (
          <span className={styles.avatarFallback}>{initials || "TL"}</span>
        )}
        <span className={styles.name}>{user.name}</span>
        <ChevronDown className={styles.chevron} aria-hidden="true" />
      </button>
      {open ? (
        <div ref={menuRef} className={styles.menu} role="menu">
          <div className={styles.menuHeader}>
            <p className={styles.menuName}>{user.name}</p>
            <p className={styles.menuRole}>{roleLabel[user.role]}</p>
          </div>
          <Link
            href={profileHref[user.role]}
            className={styles.menuItem}
            onClick={() => setOpen(false)}
          >
            Profile
          </Link>
          <button
            type="button"
            className={styles.menuItem}
            onClick={handleSignOut}
          >
            Sign out
          </button>
          {signOutError ? <p className={styles.error}>Could not sign out. Please try again.</p> : null}
        </div>
      ) : null}
    </div>
  );
}