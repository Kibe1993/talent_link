import Link from "next/link";
import { redirect } from "next/navigation";
import {
  Search,
  Bookmark,
  KeyRound,
  Briefcase,
  CreditCard,
  ArrowUpRight,
  Package,
  Clock,
} from "lucide-react";
import shell from "@/components/shell.module.css";
import styles from "./page.module.css";
import { requireEmployer, accessRedirect } from "@/lib/marketplace/accounts";
import { counties } from "@/lib/marketplace/catalog";
import { employerReadiness } from "@/lib/marketplace/onboarding";
import { one } from "@/lib/marketplace/params";
import { getOptionalViewer, listJobs, employerDashboardAggregate } from "@/lib/marketplace/queries";
import { marketplace } from "@/lib/marketplace/store";
import { DashboardShell, type DashboardNavItem } from "@/components/shared/DashboardShell";
import { StatTile } from "@/components/ui/stat-tile";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";

export const dynamic = "force-dynamic";

const SIDEBAR_ITEMS: DashboardNavItem[] = [
  { href: "/employer/dashboard", label: "Overview", icon: "layout-dashboard" },
  { href: "/employer/dashboard/analytics", label: "Analytics", icon: "bar-chart-3" },
  { href: "/employer/search", label: "Search Talent", icon: "search" },
  { href: "/employer/saved", label: "Saved Candidates", icon: "bookmark" },
  { href: "/employer/unlocked", label: "Unlocked Contacts", icon: "key-round" },
  { href: "/employer/messages", label: "Messages", icon: "mail" },
  { href: "/employer/jobs", label: "Job Listings", icon: "briefcase" },
  { href: "/employer/payments", label: "Payments and Access", icon: "credit-card" },
  { href: "/employer/profile", label: "Company Profile", icon: "building-2" },
  { href: "/employer/notifications", label: "Notifications", icon: "bell" },
  { href: "/account", label: "Settings", icon: "settings" },
  { href: "/account", label: "Logout", icon: "log-out", pinned: true },
];

export default async function EmployerDashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const viewer = await getOptionalViewer();
  const access = requireEmployer(viewer);
  if (!access.ok) {
    redirect(accessRedirect("employer", access.reason));
  }

  const params = await searchParams;
  const [profile, payments, jobs, aggregate] = await Promise.all([
    marketplace.employerProfile(viewer!.id),
    marketplace.paymentsFor(viewer!.id),
    listJobs(),
    employerDashboardAggregate(viewer!),
  ]);
  const employerJobs = jobs.filter((job) => job.employerId === viewer!.id);
  const readiness = employerReadiness(profile ?? { organization: "", county: "", about: "" });

  const displayName = profile?.organization ?? viewer!.name;
  const logoUrl = profile?.details?.logoFile ? `/media/logos/${viewer!.id}` : undefined;
  return (
    <DashboardShell items={SIDEBAR_ITEMS} name={displayName} logoUrl={logoUrl}>
      <div className={styles.main}>
        <div className={styles.header}>
          <div className={styles.titleRow}>
            <h1 className={shell.title}>Dashboard</h1>
            {aggregate.verificationStatus === "approved" ? (
              <Badge tone="verified">Verified</Badge>
            ) : aggregate.verificationStatus === "pending" ? (
              <Badge tone="warning">Verification pending</Badge>
            ) : aggregate.verificationStatus === "rejected" ? (
              <Badge tone="danger">Verification rejected</Badge>
            ) : (
              <Badge tone="neutral">Not verified</Badge>
            )}
          </div>
          <p className={shell.lead}>
            Welcome back, {displayName}. Manage your hiring activity and access.
          </p>
        </div>

        {one(params.saved) === "1" ? (
          <p role="status" className={shell.status}>Company profile saved.</p>
        ) : null}

        <div className={styles.statsRow}>
          <StatTile className={styles.statSolid} icon={<Bookmark size={20} aria-hidden="true" />} label="Saved candidates" value={aggregate.savedCandidatesCount} />
          <StatTile className={styles.statTint} icon={<KeyRound size={20} aria-hidden="true" />} label="Unlocked contacts" value={aggregate.unlockedContactsCount} />
          <StatTile className={styles.statOutline} icon={<Briefcase size={20} aria-hidden="true" />} label="Job listings" value={jobs.length} />
          <StatTile className={styles.statTint} icon={<CreditCard size={20} aria-hidden="true" />} label="Payments" value={payments.length} />
        </div>

        <Card className={styles.searchCard}>
          <div className={styles.searchHeading}>
            <h2 className={styles.cardTitle}>Search talent</h2>
            <p>Find skilled professionals across Kenya.</p>
          </div>
          <form action="/employer/search" method="get" className={styles.searchForm}>
            <label className={styles.searchField}>
              Skills, role or keywords
              <input name="q" placeholder="e.g. accountant, plumbing" />
            </label>
            <label className={styles.searchField}>
              County
              <select name="county" defaultValue="">
                <option value="">All counties</option>
                {counties.map((county) => <option key={county}>{county}</option>)}
              </select>
            </label>
            <button className={styles.searchButton} type="submit"><Search size={17} aria-hidden="true" />Search</button>
          </form>
        </Card>

        <div className={styles.contentGrid}>
          <Card className={styles.accessCard}>
            <h2 className={styles.cardTitle}>Access package</h2>
            {aggregate.activeEntitlement ? (
              <div className={styles.packageInfo}>
                <Package size={20} aria-hidden="true" />
                <div>
                  <p className={styles.packageName}>{aggregate.activeEntitlement.tier}</p>
                  <p className={styles.packageExpiry}>
                    <Clock size={14} aria-hidden="true" />
                    {aggregate.activeEntitlement.daysRemaining} days remaining
                  </p>
                </div>
              </div>
            ) : viewer!.subscribed ? (
              <div className={styles.packageInfo}>
                <Package size={20} aria-hidden="true" />
                <div>
                  <p className={styles.packageName}>{viewer!.plan}</p>
                  <p className={styles.packageExpiry}>
                    <Clock size={14} aria-hidden="true" />
                    Valid until {viewer!.subscriptionExpiresAt?.slice(0, 10) ?? ""}
                  </p>
                </div>
              </div>
            ) : (
              <div className={styles.noPackage}>
                <p className={styles.noPackageText}>No active package</p>
                <Link href="/employer/pricing" className={styles.pricingLink}>
                  View pricing
                  <ArrowUpRight size={14} aria-hidden="true" />
                </Link>
              </div>
            )}
            <p className={styles.accessNote}>
              One-time payment. No automatic recurring fees. Contact unlocks are tied to your active package.
            </p>
          </Card>

          <Card className={styles.profileCard}>
            <h2 className={styles.cardTitle}>Company profile</h2>
            <p className={styles.completionText}>
              Profile {readiness.percent}% complete
            </p>
            <div className={styles.completionBar}>
              <div className={styles.completionFill} style={{ width: `${readiness.percent}%` }} />
            </div>
            <Link href="/employer/profile" className={styles.updateButton}>
              Edit Company Profile
              <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          </Card>

          <Card className={styles.actionsCard}>
            <h2 className={styles.cardTitle}>Quick actions</h2>
            <div className={styles.actionsList}>
                <Link href="/employer/search" className={styles.actionLink}>
                <Search size={18} aria-hidden="true" />
                <span>Find Talent</span>
              </Link>
              <Link href="/employer/saved" className={styles.actionLink}>
                <Bookmark size={18} aria-hidden="true" />
                <span>Saved Candidates</span>
              </Link>
              <Link href="/employer/jobs/new" className={styles.actionLink}>
                <Briefcase size={18} aria-hidden="true" />
                <span>Post a Job</span>
              </Link>
                <Link href="/employer/pricing" className={styles.actionLink}>
                <CreditCard size={18} aria-hidden="true" />
                <span>View Pricing</span>
              </Link>
            </div>
          </Card>

          <Card className={styles.jobsCard}>
            <h2 className={styles.cardTitle}>Recent job listings</h2>
            {jobs.length ? (
              <ul className={styles.jobsList}>
                {jobs.slice(0, 5).map((job) => (
                  <li key={job.id} className={styles.jobItem}>
                    <Link href={`/employer/jobs/${job.id}/applications`} className={styles.jobLink}>
                      {job.title}
                    </Link>
                    <span className={styles.jobDate}>{job.createdAt.slice(0, 10)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                title="No job listings yet"
                description="Post a job to start receiving applications from candidates."
                action={{ label: "Post a job", href: "/employer/jobs/new" }}
              />
            )}
          </Card>

          <Card className={styles.paymentsCard}>
            <h2 className={styles.cardTitle}>Recent payments</h2>
            {payments.length ? (
              <ul className={styles.paymentsList}>
                {payments.slice(0, 5).map((payment) => (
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
                action={{ label: "View pricing", href: "/employer/pricing" }}
              />
            )}
            {payments.length > 0 ? (
              <Link href="/employer/payments" className={styles.textLink}>
                View payment history
              </Link>
            ) : null}
          </Card>
        </div>
      </div>
    </DashboardShell>
  );
}
