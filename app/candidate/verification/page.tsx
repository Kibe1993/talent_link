import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldCheck, Clock, XCircle, ArrowLeft } from "lucide-react";
import shell from "@/components/shell.module.css";
import styles from "./page.module.css";
import { requireCandidateAsync, accessRedirect } from "@/lib/marketplace/accounts";
import { getOptionalViewer, ownProfile, getCandidateAvatarUrl } from "@/lib/marketplace/queries";
import { VerificationBadge } from "@/components/ui/verification-badge";
import { PremiumChip } from "@/components/ui/premium-chip";
import { Card } from "@/components/ui/card";
import type { VerificationStatus, PremiumCategory } from "@/lib/marketplace/types";
import { DashboardLayout } from "@/components/shared/dashboard/DashboardLayout";
import { CANDIDATE_NAV_GROUPS, type DashboardUser } from "@/lib/dashboard-nav";
import { logSurfaceRemoved } from "@/lib/marketplace/actions";

export const dynamic = "force-dynamic";

export default async function CandidateVerificationPage() {
  const viewer = await getOptionalViewer();
  const access = await requireCandidateAsync(viewer);
  if (!access.ok) {
    redirect(accessRedirect("candidate", access.reason));
  }

  await logSurfaceRemoved({ surface: "verification" });

  const profile = await ownProfile(viewer!);
  const verificationStatus: VerificationStatus = profile?.verificationStatus ?? "unverified";
  const premiumCategory: PremiumCategory = profile?.premiumCategory ?? "none";

  const avatarUrl = await getCandidateAvatarUrl();
  const dashboardUser: DashboardUser = { name: viewer!.name, role: "candidate", avatarUrl: avatarUrl ?? undefined, verificationStatus };
  return (
    <DashboardLayout nav={CANDIDATE_NAV_GROUPS} user={dashboardUser}>
      <div className={shell.page}>
      <Link href="/candidate/dashboard" className={styles.backLink}>
        <ArrowLeft size={16} aria-hidden="true" />
        Back to dashboard
      </Link>

      <h1 className={shell.title}>Verification</h1>
      <p className={shell.lead}>
        Verification is performed by administrators. Your identity and qualifications are reviewed
        by our team to ensure employers can trust your profile.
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
                  An administrator will contact you with further instructions.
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

          <div className={styles.pendingNotice} role="status">
            <ShieldCheck size={18} aria-hidden="true" />
            <p>
              Verification is handled by administrators. You do not need to submit documents yourself.
              If additional information is needed, an administrator will contact you.
            </p>
          </div>
        </Card>
      </section>
      </div>
    </DashboardLayout>
  );
}