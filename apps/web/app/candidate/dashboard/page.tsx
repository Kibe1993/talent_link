import Link from "next/link";
import { redirect } from "next/navigation";
import {
  LayoutDashboard,
  User,
  FileText,
  Video,
  Briefcase,
  SlidersHorizontal,
  Eye,
  ShieldCheck,
  Bell,
  Settings,
  LogOut,
  ArrowUpRight,
  AlertCircle,
  Clock,
  Mail,
} from "lucide-react";
import shell from "@/components/shell.module.css";
import { DashboardShell, type DashboardNavItem } from "@/components/shared/DashboardShell";
import styles from "./page.module.css";
import { requireCandidate } from "@/lib/marketplace/accounts";
import { getViewer, ownProfile, candidateDashboardAggregate } from "@/lib/marketplace/queries";
import { marketplace } from "@/lib/marketplace/store";
import { computeCompletion, isStale, daysSinceUpdate } from "@/lib/marketplace/completion";
import { Card } from "@/components/ui/card";
import { VerificationBadge } from "@/components/ui/verification-badge";
import { PremiumChip } from "@/components/ui/premium-chip";
import { EmptyState } from "@/components/ui/empty-state";
import type { ProfileStatus, VerificationStatus, PremiumCategory } from "@/lib/marketplace/types";

export const dynamic = "force-dynamic";

const SIDEBAR_ITEMS: DashboardNavItem[] = [
  { href: "/candidate/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/candidate/profile", label: "My Profile", icon: User },
  { href: "/candidate/documents", label: "CV and Documents", icon: FileText },
  { href: "/candidate/videos", label: "Video Introduction", icon: Video },
  { href: "/candidate/profile", label: "Skills and Experience", icon: Briefcase },
  { href: "/candidate/profile", label: "Work Preferences", icon: SlidersHorizontal },
  { href: "/candidate/visibility", label: "Profile Visibility", icon: Eye },
  { href: "/candidate/verification", label: "Verification", icon: ShieldCheck },
  { href: "/candidate/notifications", label: "Notifications", icon: Bell },
  { href: "/account", label: "Settings", icon: Settings },
  { href: "/account", label: "Logout", icon: LogOut, pinned: true },
];

const STATUS_LABELS: Record<ProfileStatus, string> = {
  draft: "Draft",
  published: "Published",
  "pending-verification": "Pending Verification",
  verified: "Verified",
  "requires-attention": "Requires Attention",
  "hidden-inactivity": "Hidden due to inactivity",
};

export default async function CandidateDashboardPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const viewer = await getViewer();
  const access = requireCandidate(viewer);
  if (!access.ok) {
    redirect(access.reason === "other-account" ? "/sign-in/candidate" : "/get-started/candidate");
  }

  const profile = await ownProfile(viewer!);
  const applications = await marketplace.applicationsForCandidate(viewer!.id);
  const params = await searchParams;
  const aggregate = await candidateDashboardAggregate(viewer!);

  const completion = computeCompletion(profile);
  const stale = isStale(profile);
  const daysSince = daysSinceUpdate(profile);
  const verificationStatus: VerificationStatus = profile?.verificationStatus ?? "unverified";
  const premiumCategory: PremiumCategory = profile?.premiumCategory ?? "none";
  const profileStatus: ProfileStatus = stale
    ? "hidden-inactivity"
    : profile?.profileStatus ?? (profile ? "published" : "draft");

  return (
    <DashboardShell items={SIDEBAR_ITEMS} name={viewer!.name}>
      <div className={styles.main}>
        <div className={styles.header}>
          <h1 className={shell.title}>Dashboard</h1>
          <p className={shell.lead}>
            Welcome back, {viewer!.name}. Manage your profile, track activity, and pursue verification.
          </p>
        </div>

        {one(params.applied) === "1" ? (
          <p role="status" className={shell.status}>Your application has been submitted.</p>
        ) : null}

        <div className={styles.statsRow} aria-label="Profile activity">
          <div className={styles.activityStat}><span>Profile views</span><strong>{aggregate.profileViews}</strong></div>
          <div className={styles.activityStat}><span>Applications</span><strong>{aggregate.applications}</strong></div>
          <div className={styles.activityStat}><span>Shortlisted by</span><strong>{aggregate.shortlistedBy}</strong></div>
          <div className={styles.activityStat}><span>Unread messages</span><strong>{aggregate.unreadMessages}</strong></div>
        </div>

        <div className={styles.contentGrid}>
          <Card className={styles.completionCard}>
            <h2 className={styles.cardTitle}>Profile completion</h2>
            <div className={styles.completionVisual}>
              <div className={styles.completionRing} role="img" aria-label={`Profile ${completion}% complete`} style={{ background: `conic-gradient(var(--color-accent) ${completion}%, rgb(255 255 255 / 24%) ${completion}%)` }}>
                <span>{completion}%</span>
              </div>
              <p className={styles.completionText}>
                {completion === 100
                  ? "Your profile is complete. Great work!"
                  : completion >= 70
                    ? "Your profile is mostly complete. Add the remaining details to maximise visibility."
                    : "Complete your profile to improve your chances of being found by employers."}
              </p>
            </div>
            <Link href="/candidate/profile" className={styles.updateButton}>
              Update Profile
              <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          </Card>

          <Card className={styles.statusCard}>
            <h2 className={styles.cardTitle}>Profile status</h2>
            <div className={styles.statusRow}>
              <span className={[styles.statusIndicator, styles[`status-${profileStatus}`]].filter(Boolean).join(" ")} />
              <span className={styles.statusLabel}>{STATUS_LABELS[profileStatus]}</span>
            </div>
            <div className={styles.badgeRow}>
              <VerificationBadge status={verificationStatus} />
              {premiumCategory !== "none" ? <PremiumChip category={premiumCategory} /> : null}
              {verificationStatus === "unverified" ? (
                <span className={styles.unverifiedText}>Not verified</span>
              ) : null}
            </div>
            {stale ? (
              <div className={styles.staleNotice} role="alert">
                <AlertCircle size={16} aria-hidden="true" />
                <p>
                  Your profile has not been updated for {daysSince ?? "over 90"} days and is hidden
                  from employer search. Update your profile to make it visible again.
                </p>
              </div>
            ) : daysSince !== null && daysSince > 30 ? (
              <div className={styles.reminderNotice} role="status">
                <Clock size={16} aria-hidden="true" />
                <p>
                  Your profile was last updated {daysSince} days ago. Consider refreshing it to
                  stay visible and relevant.
                </p>
              </div>
            ) : null}
            <Link href="/candidate/verification" className={styles.textLink}>
              View Verification Status
            </Link>
          </Card>

          <Card className={styles.actionsCard}>
            <h2 className={styles.cardTitle}>Quick actions</h2>
            <div className={styles.actionsList}>
              <Link href="/candidate/profile" className={styles.actionLink}>
                <User size={18} aria-hidden="true" />
                <span>Edit Profile</span>
              </Link>
              <Link href="/candidate/documents" className={styles.actionLink}>
                <FileText size={18} aria-hidden="true" />
                <span>Manage Documents</span>
              </Link>
              <Link href="/candidate/profile" className={styles.actionLink}>
                <SlidersHorizontal size={18} aria-hidden="true" />
                <span>Update Availability</span>
              </Link>
              {profile ? (
                <Link href={`/talent/${profile.id}`} className={styles.actionLink}>
                  <Eye size={18} aria-hidden="true" />
                  <span>View Public Profile</span>
                </Link>
              ) : null}
              <Link href="/find-work" className={styles.actionLink}>
                <Briefcase size={18} aria-hidden="true" />
                <span>Browse Opportunities</span>
              </Link>
              <Link href="/candidate/messages" className={styles.actionLink}>
                <Mail size={18} aria-hidden="true" />
                <span>Messages{aggregate.unreadMessages > 0 ? ` (${aggregate.unreadMessages} unread)` : ""}</span>
              </Link>
            </div>
          </Card>

          <Card className={styles.applicationsCard}>
            <h2 className={styles.cardTitle}>Recent applications</h2>
            {applications.length ? (
              <ul className={styles.applicationsList}>
                {applications.slice(0, 5).map(({ application, job }) => (
                  <li key={application.id} className={styles.applicationItem}>
                    <span className={styles.applicationTitle}>{job?.title ?? "Opportunity"}</span>
                    <span className={styles.applicationStatus}>{application.status}</span>
                    <span className={styles.applicationDate}>{application.createdAt.slice(0, 10)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                title="No applications yet"
                description="Browse available opportunities and apply to roles that match your skills."
                action={{ label: "Browse opportunities", href: "/find-work" }}
              />
            )}
          </Card>
        </div>
      </div>
    </DashboardShell>
  );
}

function one(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}
