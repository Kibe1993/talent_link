import { auth } from "@clerk/nextjs/server";
import Link from "next/link";
import { ShieldX } from "lucide-react";
import type { ReactNode } from "react";
import { DashboardLayout } from "@/components/shared/dashboard/DashboardLayout";
import { SiteHeader } from "@/components/SiteHeader";
import { clerkConfigured } from "@/lib/config";
import { requireAdmin } from "@/lib/server/auth/require-admin";
import { DomainError, ErrUnauthenticated, ErrForbidden, ErrDatabaseUnavailable } from "@/lib/server/errors";
import { ADMIN_NAV_GROUPS, type DashboardUser } from "@/lib/dashboard-nav";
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
            <p className={styles.deniedText}>Authentication is not configured. Clerk must be configured before administrator access can be checked.</p>
          </div>
        </div>
      </>
    );
  }

  const session = await auth();
  const token = await session.getToken();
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
  let message = "Administrator access could not be checked.";
  try {
    await requireAdmin();
    allowed = true;
  } catch (err) {
    if (err === ErrUnauthenticated || (err instanceof DomainError && err.httpStatus === 401)) {
      message = "Sign in to check administrator access.";
    } else if (err === ErrForbidden || (err instanceof DomainError && err.httpStatus === 403)) {
      message = "This account does not have the administrator role.";
    } else if (err === ErrDatabaseUnavailable || (err instanceof DomainError && err.httpStatus === 503)) {
      message = "The database could not be reached. Administrator access was not granted.";
    } else {
      message = "Administrator access could not be checked.";
    }
  }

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

  const adminUser: DashboardUser = {
    name: "Platform admin",
    role: "admin",
  };

  return (
    <DashboardLayout nav={ADMIN_NAV_GROUPS} user={adminUser}>
      {children}
    </DashboardLayout>
  );
}