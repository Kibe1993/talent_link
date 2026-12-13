import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldCheck, Clock, XCircle, Info, FileText, ArrowLeft } from "lucide-react";
import shell from "@/components/shell.module.css";
import styles from "./page.module.css";
import { requireCandidate, accessRedirect } from "@/lib/marketplace/accounts";
import { getOptionalViewer, ownProfile } from "@/lib/marketplace/queries";
import { VerificationBadge } from "@/components/ui/verification-badge";
import { PremiumChip } from "@/components/ui/premium-chip";
import { Card } from "@/components/ui/card";
import type { VerificationStatus, PremiumCategory } from "@/lib/marketplace/types";
import { DashboardLayout } from "@/components/shared/dashboard/DashboardLayout";
import { CANDIDATE_NAV_GROUPS, type DashboardUser } from "@/lib/dashboard-nav";

export const dynamic = "force-dynamic";

const LEVELS: Array<{
  tier: PremiumCategory;
  title: string;
  description: string;
  checks: string[];
}> = [
  {
    tier: "bronze",
    title: "Bronze",
    description: "Basic identity verification. An administrator reviews your national ID and a selfie or live check to confirm you are who you say you are.",
    checks: [
      "National ID document reviewed",
      "Selfie or live identity check",
      "Profile details match submitted documents",
    ],
  },
  {
    tier: "silver",
    title: "Silver",
    description: "Identity verification plus additional screening. We may contact your former employers or referees to confirm work history and qualifications.",
    checks: [
      "All Bronze checks",
      "Former employer contacted (most recent role)",
      "At least one professional reference verified",
    ],
  },
  {
    tier: "gold",
    title: "Gold",
    description: "Our most comprehensive screening. Multiple references contacted, academic certificates verified with issuing institutions, and professional qualifications validated.",
    checks: [
      "All Silver checks",
      "Additional references contacted (two or more)",
      "Academic certificates verified with issuing institution",
      "Professional qualifications validated",
    ],
  },
];

export default async function CandidateVerificationPage() {
  const viewer = await getOptionalViewer();
  const access = requireCandidate(viewer);
  if (!access.ok) {
    redirect(accessRedirect("candidate", access.reason));
  }

  const profile = await ownProfile(viewer!);
  const verificationStatus: VerificationStatus = profile?.verificationStatus ?? "unverified";
  const premiumCategory: PremiumCategory = profile?.premiumCategory ?? "none";

  const dashboardUser: DashboardUser = { name: viewer!.name, role: "candidate" };
  return (
    <DashboardLayout nav={CANDIDATE_NAV_GROUPS} user={dashboardUser}>
      <div className={shell.page}>
      <Link href="/candidate/dashboard" className={styles.backLink}>
        <ArrowLeft size={16} aria-hidden="true" />
        Back to dashboard
      </Link>

      <h1 className={shell.title}>Verification</h1>
      <p className={shell.lead}>
        Verification confirms your identity and qualifications so employers can trust your profile.
        Higher tiers unlock stronger signals on your candidate card.
      </p>

      <section className={styles.statusSection}>
        <Card>
          <h2 className={styles.sectionTitle}>Your verification status</h2>
          <div className={styles.statusRow}>
            <VerificationBadge status={verificationStatus} />
            {premiumCategory !== "none" ? <PremiumChip category={premiumCategory} /> : null}
            {verificationStatus === "unverified" ? (
              <span className={styles.unverifiedLabel}>Not yet verified</span>
            ) : null}
          </div>

          {verificationStatus === "rejected" ? (
            <div className={styles.rejectionNotice} role="alert">
              <XCircle size={18} aria-hidden="true" />
              <div>
                <p className={styles.rejectionTitle}>Your verification was not approved.</p>
                <p className={styles.rejectionBody}>
                  Review the requirements below and resubmit once you have the correct documents.
                  If you believe this was an error, contact support.
                </p>
              </div>
            </div>
          ) : null}

          {verificationStatus === "pending" ? (
            <div className={styles.pendingNotice} role="status">
              <Clock size={18} aria-hidden="true" />
              <p>
                Your documents are in the review queue. An administrator will review them and
                update your status. This typically takes 2–3 business days.
              </p>
            </div>
          ) : null}

          {verificationStatus === "verified" ? (
            <div className={styles.verifiedNotice} role="status">
              <ShieldCheck size={18} aria-hidden="true" />
              <p>
                You are verified{premiumCategory !== "none" ? ` at the ${premiumCategory} level` : ""}.
                Employers see your verification badge on your candidate card.
              </p>
            </div>
          ) : null}
        </Card>
      </section>

      <section className={styles.levelsSection}>
        <h2 className={styles.sectionHeading}>Verification levels</h2>
        <p className={styles.sectionSubheading}>
          Each level represents a deeper layer of screening. You can pursue a higher level
          after completing the one below it.
        </p>
        <div className={styles.levelsGrid}>
          {LEVELS.map((level) => {
            const isCurrent = premiumCategory === level.tier;
            return (
              <Card key={level.tier} className={isCurrent ? styles.levelCardCurrent : undefined}>
                <div className={styles.levelHeader}>
                  <h3 className={styles.levelTitle}>{level.title}</h3>
                  {isCurrent ? <span className={styles.currentChip}>Your level</span> : null}
                </div>
                <p className={styles.levelDescription}>{level.description}</p>
                <ul className={styles.checksList}>
                  {level.checks.map((check) => (
                    <li key={check} className={styles.checkItem}>
                      <ShieldCheck size={14} aria-hidden="true" />
                      <span>{check}</span>
                    </li>
                  ))}
                </ul>
              </Card>
            );
          })}
        </div>
      </section>

      <section className={styles.submitSection}>
        <Card>
          <div className={styles.submitHeader}>
            <FileText size={20} aria-hidden="true" />
            <h2 className={styles.sectionTitle}>Submit documents for verification</h2>
          </div>
          <div className={styles.comingNotice} role="status">
            <Info size={18} aria-hidden="true" />
            <div>
              <p className={styles.comingTitle}>Document submission is coming soon.</p>
              <p className={styles.comingBody}>
                We are finalising the secure document upload and review pipeline.
                Once available, you will be able to upload your national ID, certificates,
                and references directly from this page. Your documents are stored securely
                and are never shared with employers.
              </p>
            </div>
          </div>
        </Card>
      </section>

      <section className={styles.privacySection}>
        <Card>
          <h2 className={styles.sectionTitle}>Privacy and security</h2>
          <ul className={styles.privacyList}>
            <li>Your national ID document is stored securely and is never exposed to employers.</li>
            <li>Only administrators with the verification role can review your documents.</li>
            <li>Verification decisions are recorded in an audit log with a timestamp.</li>
            <li>You can request deletion of your verification documents at any time.</li>
          </ul>
        </Card>
      </section>
      </div>
    </DashboardLayout>
  );
}