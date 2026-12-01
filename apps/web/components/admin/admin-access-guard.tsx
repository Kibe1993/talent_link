import { auth } from "@clerk/nextjs/server";
import Link from "next/link";
import { ShieldX } from "lucide-react";
import type { ReactNode } from "react";
import { DashboardShell } from "@/components/shared/DashboardShell";
import { SiteHeader } from "@/components/SiteHeader";
import { apiUrl, readProblem } from "@/lib/api";
import { clerkConfigured } from "@/lib/config";
import { adminNavItems } from "@/app/admin/nav";
import styles from "@/app/admin/page.module.css";

type AdminAccessGuardProps = {
  children: ReactNode;
};

export async function AdminAccessGuard({ children }: AdminAccessGuardProps) {
  if (!clerkConfigured) {
    return (
      <>
        <SiteHeader />
        <div className={styles.denied}>
          <div className={styles.deniedCard}>
            <ShieldX size={32} aria-hidden="true" />
            <h1 className={styles.title}>Administration</h1>
            <p className={styles.deniedText}>Authentication is not configured. Clerk and the Go API must be configured before administrator access can be checked.</p>
          </div>
        </div>
      </>
    );
  }

  const { getToken } = await auth();
  const token = await getToken();
  if (!token) {
    return (
      <>
        <SiteHeader />
        <div className={styles.denied}>
          <div className={styles.deniedCard}>
            <ShieldX size={32} aria-hidden="true" />
            <h1 className={styles.title}>Admin portal</h1>
            <p className={styles.deniedText}>Sign in to check administrator access.</p>
            <Link className={styles.signInLink} href="/sign-in?redirect_url=/admin">Sign in</Link>
          </div>
        </div>
      </>
    );
  }

  let allowed = false;
  let message = "The Go API could not be reached. Administrator access was not granted.";
  try {
    const response = await fetch(apiUrl("/v1/admin/ping"), { headers: { Authorization: "Bearer " + token }, cache: "no-store" });
    if (!response.ok) {
      const problem = await readProblem(response);
      message = problem?.status === 403 ? "This account does not have the administrator role." : problem?.detail ?? "Administrator access could not be checked.";
    } else {
      allowed = true;
    }
  } catch { /* Keep the fail-closed message. */ }

  if (!allowed) {
    return (
      <>
        <SiteHeader />
        <div className={styles.denied}>
          <div className={styles.deniedCard}>
            <ShieldX size={32} aria-hidden="true" />
            <h1 className={styles.title}>Access unavailable</h1>
            <p className={styles.deniedText}>{message}</p>
            <Link className={styles.signInLink} href="/">Back to home</Link>
          </div>
        </div>
      </>
    );
  }

  return (
    <DashboardShell items={adminNavItems} name="Platform admin" initials="AD">
      {children}
    </DashboardShell>
  );
}