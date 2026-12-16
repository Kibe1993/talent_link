import { auth } from "@clerk/nextjs/server";
import Link from "next/link";
import { Users, Building2, FileCheck, CreditCard, Package, Tag, ScrollText, ShieldCheck } from "lucide-react";
import { AdminAccessGuard } from "@/components/admin/admin-access-guard";
import { AdminErrorState } from "@/components/admin/admin-error-state";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { StatTile } from "@/components/ui/stat-tile";
import { EmptyState } from "@/components/ui/empty-state";
import { fetchAdminStats, fetchAdminActivity, AdminApiError } from "@/lib/admin/api";
import type { AdminActivityEntry } from "@/lib/admin/types";
import styles from "./page.module.css";

export const dynamic = "force-dynamic";

function formatCurrency(cents: number): string {
  return `KES ${(cents / 100).toLocaleString()}`;
}

function ActivityFeed({ items }: { items: AdminActivityEntry[] }) {
  if (!items || items.length === 0) {
    return <EmptyState title="No recent activity" description="Admin actions will appear here." />;
  }
  return (
    <ul className={styles.activityList}>
      {items.map((entry) => (
        <li key={entry.id} className={styles.activityItem}>
          <span className={styles.activityAction}>{entry.actionType}</span>
          <span className={styles.activityAdmin}>{entry.adminEmail}</span>
          <span className={styles.activityTime}>{new Date(entry.createdAt).toLocaleString()}</span>
        </li>
      ))}
    </ul>
  );
}

export default async function AdminPage() {
  return (
    <AdminAccessGuard>
      <AdminContent />
    </AdminAccessGuard>
  );
}

async function AdminContent() {
  const { getToken } = await auth();
  const token = await getToken();
  if (!token) {
    return <AdminErrorState message="Authentication required." />;
  }

  let stats: Record<string, unknown> | null = null;
  let activity: AdminActivityEntry[] = [];
  let error: string | null = null;

  try {
    const [statsResult, activityResult] = await Promise.all([
      fetchAdminStats(token),
      fetchAdminActivity(token),
    ]);
    stats = statsResult as unknown as Record<string, unknown>;
    activity = Array.isArray(activityResult) ? (activityResult as AdminActivityEntry[]) : ((activityResult as { items?: AdminActivityEntry[] })?.items) ?? [];
  } catch (err) {
    error = err instanceof AdminApiError ? err.message : "Could not load dashboard data.";
  }

  if (error) {
    return <AdminErrorState message={error} retryHref="/admin" />;
  }

  const totalCandidates = Number(stats?.candidates ?? 0);
  const totalEmployers = Number(stats?.employers ?? 0);
  const pendingCandidateVerifications = Number(stats?.pendingCandidateVerifications ?? 0);
  const pendingEmployerVerifications = Number(stats?.pendingEmployerVerifications ?? 0);

  const revenue = stats?.revenue as Record<string, unknown> | null | undefined;
  const revenueCents = Number(revenue?.totalRevenueCents ?? 0);

  return (
    <div className={styles.main}>
      <AdminPageHeader eyebrow="TALENT LINK / ADMINISTRATION" title="Platform overview" lead="Monitor marketplace activity and manage platform operations." />
      <div className={styles.stats}>
        <StatTile icon={<Users size={20} aria-hidden="true" />} label="Candidates" value={totalCandidates} />
        <StatTile icon={<Building2 size={20} aria-hidden="true" />} label="Employers" value={totalEmployers} />
        <StatTile icon={<FileCheck size={20} aria-hidden="true" />} label="Pending candidate verifications" value={pendingCandidateVerifications} />
        <StatTile icon={<FileCheck size={20} aria-hidden="true" />} label="Pending employer verifications" value={pendingEmployerVerifications} />
        <StatTile icon={<CreditCard size={20} aria-hidden="true" />} label="Revenue" value={formatCurrency(revenueCents)} />
      </div>
      <div className={styles.section}>
        <h2 className={styles.heading}>Recent activity</h2>
        <ActivityFeed items={activity} />
      </div>
      <div className={styles.section}>
        <h2 className={styles.heading}>Management</h2>
        <div className={styles.cards}>
          <Link className={styles.card} href="/admin/users">
            <ShieldCheck size={22} aria-hidden="true" />
            <h3>Users</h3>
            <p>Manage user accounts and admin roles.</p>
          </Link>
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
    </div>
  );
}
