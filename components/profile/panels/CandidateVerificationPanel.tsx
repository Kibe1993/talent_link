import { ShieldCheck, Clock, XCircle } from "lucide-react";
import shell from "@/components/shell.module.css";
import { getOptionalViewer, ownProfile } from "@/lib/marketplace/queries";
import { VerificationBadge } from "@/components/ui/verification-badge";
import { PremiumChip } from "@/components/ui/premium-chip";
import { Card } from "@/components/ui/card";
import type { VerificationStatus, PremiumCategory } from "@/lib/marketplace/types";
import styles from "@/app/candidate/verification/page.module.css";

type Viewer = NonNullable<Awaited<ReturnType<typeof getOptionalViewer>>>;

export async function CandidateVerificationPanel({ viewer }: { viewer: Viewer }) {
  const profile = await ownProfile(viewer);
  const verificationStatus: VerificationStatus = profile?.verificationStatus ?? "unverified";
  const premiumCategory: PremiumCategory = profile?.premiumCategory ?? "none";

  return (
    <div className={shell.page}>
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
  );
}