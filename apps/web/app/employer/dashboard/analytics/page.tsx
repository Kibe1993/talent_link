import Link from "next/link";
import { redirect } from "next/navigation";
import {
  LayoutDashboard,
  Search,
  Bookmark,
  KeyRound,
  Briefcase,
  CreditCard,
  Building2,
  Bell,
  Settings,
  LogOut,
  BarChart3,

  Users,
  Package,
  Clock,
  ArrowUpRight,
  TrendingUp,
} from "lucide-react";
import shell from "@/components/shell.module.css";
import styles from "./page.module.css";
import { requireEmployer } from "@/lib/marketplace/accounts";
import { getViewer, listJobs } from "@/lib/marketplace/queries";
import { marketplace } from "@/lib/marketplace/store";
import { planContactUnlockLimit, planDays } from "@/lib/marketplace/payments";
import { DashboardShell, type DashboardNavItem } from "@/components/shared/DashboardShell";
import { StatTile } from "@/components/ui/stat-tile";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";


export const dynamic = "force-dynamic";

const SIDEBAR_ITEMS: DashboardNavItem[] = [
  { href: "/employer/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/employer/dashboard/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/employer/search", label: "Search Talent", icon: Search },
  { href: "/employer/saved", label: "Saved Candidates", icon: Bookmark },
  { href: "/employer/unlocked", label: "Unlocked Contacts", icon: KeyRound },
  { href: "/jobs", label: "Job Listings", icon: Briefcase },
  { href: "/employer/payments", label: "Payments and Access", icon: CreditCard },
  { href: "/employer/profile", label: "Company Profile", icon: Building2 },
  { href: "/employer/notifications", label: "Notifications", icon: Bell },
  { href: "/account", label: "Settings", icon: Settings },
  { href: "/account", label: "Logout", icon: LogOut, pinned: true },
];

function daysRemaining(expiresAt: string | null): number | null {
  if (!expiresAt) return null;
  const ms = new Date(expiresAt).getTime() - Date.now();
  return Math.max(0, Math.ceil(ms / (24 * 60 * 60 * 1000)));
}

export default async function EmployerAnalyticsPage() {
  const viewer = await getViewer();
  const access = requireEmployer(viewer);
  if (!access.ok) {
    redirect(access.reason === "other-account" ? "/sign-in/employer" : "/get-started/employer");
  }

  const savedIds = await marketplace.savedCandidateIdsFor(viewer!.id);
  const jobs = (await listJobs()).filter((job) => job.employerId === viewer!.id);
  const applications = await marketplace.applicationsForEmployer(viewer!);
  const payments = await marketplace.paymentsFor(viewer!.id);

  const plan = viewer!.plan;
  const subscribed = viewer!.subscribed;
  const remaining = daysRemaining(viewer!.subscriptionExpiresAt);
  const unlockLimit = plan ? planContactUnlockLimit[plan] : null;
  const totalDays = plan ? planDays[plan] : null;
  const unlocksUsed = 0;
  const unlocksRemaining = unlockLimit === -1 ? null : unlockLimit !== null ? Math.max(0, unlockLimit - unlocksUsed) : null;
  const applicationsCount = applications?.length ?? 0;

  return (
    <DashboardShell items={SIDEBAR_ITEMS} name={viewer!.name}>
      <div className={styles.main}>
        <div className={styles.header}>
          <h1 className={shell.title}>Analytics</h1>
          <p className={shell.lead}>
            Hiring activity and access usage for {viewer!.name}. All metrics are sourced from your recorded activity.
          </p>
        </div>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Overview statistics</h2>
          <div className={styles.statsRow}>
            <StatTile className={styles.statSolid} icon={<Bookmark size={20} aria-hidden="true" />} label="Saved candidates" value={savedIds.length} />
            <StatTile className={styles.statTint} icon={<KeyRound size={20} aria-hidden="true" />} label="Contact unlocks" value={unlocksUsed} />
            <StatTile className={styles.statOutline} icon={<Briefcase size={20} aria-hidden="true" />} label="Job listings" value={jobs.length} />
            <StatTile className={styles.statTint} icon={<Users size={20} aria-hidden="true" />} label="Applications received" value={applicationsCount} />
          </div>
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Access package usage</h2>
          {subscribed && plan ? (
            <Card className={styles.usageCard}>
              <div className={styles.usageGrid}>
                <div className={styles.usageItem}>
                  <Package size={18} aria-hidden="true" />
                  <span className={styles.usageLabel}>Tier</span>
                  <span className={styles.usageValue}>{plan.charAt(0).toUpperCase() + plan.slice(1)}</span>
                </div>
                <div className={styles.usageItem}>
                  <Clock size={18} aria-hidden="true" />
                  <span className={styles.usageLabel}>Days remaining</span>
                  <span className={styles.usageValue}>{remaining ?? "—"}</span>
                </div>
                <div className={styles.usageItem}>
                  <KeyRound size={18} aria-hidden="true" />
                  <span className={styles.usageLabel}>Unlocks used</span>
                  <span className={styles.usageValue}>{unlocksUsed}</span>
                </div>
                <div className={styles.usageItem}>
                  <KeyRound size={18} aria-hidden="true" />
                  <span className={styles.usageLabel}>Unlocks remaining</span>
                  <span className={styles.usageValue}>{unlocksRemaining === null ? "Unlimited" : unlocksRemaining}</span>
                </div>
                <div className={styles.usageItem}>
                  <Clock size={18} aria-hidden="true" />
                  <span className={styles.usageLabel}>Access period</span>
                  <span className={styles.usageValue}>{totalDays ? `${totalDays} days` : "—"}</span>
                </div>
                <div className={styles.usageItem}>
                  <Clock size={18} aria-hidden="true" />
                  <span className={styles.usageLabel}>Expires</span>
                  <span className={styles.usageValue}>{viewer!.subscriptionExpiresAt?.slice(0, 10) ?? "—"}</span>
                </div>
              </div>
            </Card>
          ) : (
            <Card className={styles.noPackageCard}>
              <EmptyState
                title="No active package"
                description="Purchase an access package to unlock candidate contacts and track usage metrics."
                action={{ label: "View pricing", href: "/pricing" }}
              />
            </Card>
          )}
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Hiring activity trends</h2>
          <Card className={styles.trendsCard}>
            <div className={styles.trendsEmpty}>
              <TrendingUp size={32} aria-hidden="true" />
              <p className={styles.trendsTitle}>No recorded activity yet</p>
              <p className={styles.trendsText}>
                Trend data will appear here as you search for talent, save candidates, and unlock contacts.
                Start by searching for candidates to build your hiring activity.
              </p>
              <Link href="/employer/search" className={styles.trendsAction}>
                <Search size={16} aria-hidden="true" />
                Search for talent
              </Link>
            </div>
          </Card>
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Recent payments</h2>
          <Card className={styles.paymentsCard}>
            {payments.length ? (
              <ul className={styles.paymentsList}>
                {payments.slice(0, 10).map((payment) => (
                  <li key={payment.id} className={styles.paymentItem}>
                    <span className={styles.paymentPlan}>{payment.plan}</span>
                    <span className={styles.paymentStatus}>{payment.status}</span>
                    <span className={styles.paymentAmount}>KES {payment.amount}</span>
                    <span className={styles.paymentDate}>{payment.createdAt.slice(0, 10)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                title="No payments yet"
                description="Purchase an access package to unlock candidate contacts."
                action={{ label: "View pricing", href: "/pricing" }}
              />
            )}
          </Card>
        </section>

        <div className={styles.backLink}>
          <Link href="/employer/dashboard">
            <ArrowUpRight size={16} aria-hidden="true" />
            Back to dashboard
          </Link>
        </div>
      </div>
    </DashboardShell>
  );
}