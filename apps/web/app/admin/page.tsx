import { auth } from "@clerk/nextjs/server";
import Link from "next/link";
import { ShieldX, Users, Building2, FileCheck, CreditCard, ScrollText, Package, Tag } from "lucide-react";
import { DashboardShell } from "@/components/shared/DashboardShell";
import { SiteHeader } from "@/components/SiteHeader";
import { StatTile } from "@/components/ui/stat-tile";
import { apiUrl, readProblem } from "@/lib/api";
import { clerkConfigured } from "@/lib/config";
import { adminNavItems } from "./nav";
import styles from "./page.module.css";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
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
            <Link className={styles.signInLink} href="/sign-in">Sign in</Link>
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
      <div className={styles.main}>
        <div className={styles.header}>
          <div>
            <p className={styles.eyebrow}>TALENT LINK / ADMINISTRATION</p>
            <h1 className={styles.title}>Platform overview</h1>
          </div>
          <p className={styles.lead}>Monitor marketplace activity and manage platform operations.</p>
        </div>
        <div className={styles.stats}>
          <StatTile icon={<Users size={20} aria-hidden="true" />} label="Candidates" value="—" />
          <StatTile icon={<Building2 size={20} aria-hidden="true" />} label="Employers" value="—" />
          <StatTile icon={<FileCheck size={20} aria-hidden="true" />} label="Pending verifications" value="—" />
          <StatTile icon={<CreditCard size={20} aria-hidden="true" />} label="Payments" value="—" />
        </div>
        <div className={styles.section}>
          <h2 className={styles.heading}>Management</h2>
          <div className={styles.cards}>
            <Link className={styles.card} href="/admin/candidates">
              <Users size={22} aria-hidden="true" />
              <h3>Candidates</h3>
              <p>Search, review documents, verify, manage premium.</p>
            </Link>
            <Link className={styles.card} href="/admin/employers">
              <Building2 size={22} aria-hidden="true" />
              <h3>Employers</h3>
              <p>View payment history, suspend or restore accounts.</p>
            </Link>
            <Link className={styles.card} href="/admin/verification">
              <FileCheck size={22} aria-hidden="true" />
              <h3>Verification queue</h3>
              <p>Review pending verification submissions.</p>
            </Link>
            <Link className={styles.card} href="/admin/payments">
              <CreditCard size={22} aria-hidden="true" />
              <h3>Payments</h3>
              <p>All platform payments and reconciliation.</p>
            </Link>
            <Link className={styles.card} href="/admin/packages">
              <Package size={22} aria-hidden="true" />
              <h3>Packages</h3>
              <p>Manage pricing packages and features.</p>
            </Link>
            <Link className={styles.card} href="/admin/categories">
              <Tag size={22} aria-hidden="true" />
              <h3>Categories</h3>
              <p>Manage industries and occupations.</p>
            </Link>
            <Link className={styles.card} href="/admin/audit-log">
              <ScrollText size={22} aria-hidden="true" />
              <h3>Audit log</h3>
              <p>Immutable record of all admin actions.</p>
            </Link>
          </div>
        </div>
        <div className={styles.notice}>
          <p>Stats will populate when the Go API admin endpoints are available. The dashboard structure is ready.</p>
        </div>
      </div>
    </DashboardShell>
  );
}

