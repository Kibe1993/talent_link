import { auth } from "@clerk/nextjs/server";
import Link from "next/link";
import { Users, Building2, FileCheck, CreditCard, Package, Tag, ScrollText } from "lucide-react";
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
  if (items.length === 0) {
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

  let stats: { totalCandidates: number; totalEmployers: number; pendingVerifications: number; activePackages: number; revenueCents: number } | null = null;
  let activity: AdminActivityEntry[] = [];
  let error: string | null = null;

  try {
    const [statsResult, activityResult] = await Promise.all([
      fetchAdminStats(token),
      fetchAdminActivity(token),
    ]);
    stats = statsResult;
    activity = activityResult.items;
  } catch (err) {
    error = err instanceof AdminApiError ? err.message : "Could not load dashboard data.";
  }

  if (error) {
    return <AdminErrorState message={error} retryHref="/admin" />;
  }

  return (
    <div className={styles.main}>
      <AdminPageHeader eyebrow="TALENT LINK / ADMINISTRATION" title="Platform overview" lead="Monitor marketplace activity and manage platform operations." />
      <div className={styles.stats}>
        <StatTile icon={<Users size={20} aria-hidden="true" />} label="Candidates" value={stats?.totalCandidates ?? 0} />
        <StatTile icon={<Building2 size={20} aria-hidden="true" />} label="Employers" value={stats?.totalEmployers ?? 0} />
        <StatTile icon={<FileCheck size={20} aria-hidden="true" />} label="Pending verifications" value={stats?.pendingVerifications ?? 0} />
        <StatTile icon={<CreditCard size={20} aria-hidden="true" />} label="Revenue" value={stats ? formatCurrency(stats.revenueCents) : "KES 0"} />
      </div>
      <div className={styles.section}>
        <h2 className={styles.heading}>Recent activity</h2>
        <ActivityFeed items={activity} />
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
    </div>
  );
}
